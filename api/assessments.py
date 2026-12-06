"""MySQL persistence for assessments saved in the current browser."""
import hashlib
import json
import os
import re
import secrets
from contextlib import contextmanager
from pathlib import Path
from threading import Lock
from typing import Literal

import pymysql
from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel
from pymysql.cursors import DictCursor

router = APIRouter(prefix="/assessments", tags=["Saved assessments"])
schema_lock = Lock()
schema_ready = False


@contextmanager
def database():
    global schema_ready
    conn = None
    try:
        tls_ca = os.getenv("MYSQL_SSL_CA")
        tls = {"ssl_ca": tls_ca, "ssl_verify_cert": True, "ssl_verify_identity": True} if tls_ca else {}
        conn = pymysql.connect(
            host=os.environ["MYSQL_HOST"], port=int(os.getenv("MYSQL_PORT", "3306")),
            user=os.environ["MYSQL_USER"], password=os.environ["MYSQL_PASSWORD"],
            database=os.environ["MYSQL_DATABASE"], connect_timeout=8,
            read_timeout=15, write_timeout=15, charset="utf8mb4", cursorclass=DictCursor, **tls
        )
        with conn.cursor() as cur:
            with schema_lock:
                if not schema_ready:
                    sql = Path(__file__).with_name("schema.sql").read_text(encoding="utf-8-sig")
                    for statement in sql.split(";"):
                        if statement.strip():
                            cur.execute(statement)
                    schema_ready = True
            yield cur
        conn.commit()
    except (KeyError, pymysql.MySQLError) as exc:
        raise HTTPException(503, "Assessment database unavailable. Check MySQL configuration.") from exc
    finally:
        if conn:
            conn.close()


def owner(request: Request, response: Response):
    token = request.cookies.get("road_cases", "")
    if not re.fullmatch("[0-9a-f]{64}", token):
        token = secrets.token_hex(32)
        response.set_cookie("road_cases", token, httponly=True, samesite="strict",
                            secure=request.url.scheme == "https", max_age=60*60*24*90, path="/assessments")
    return hashlib.sha256(token.encode()).hexdigest()


def save_case(request, response, inputs, result):
    with database() as cur:
        cur.execute("INSERT INTO assessments(owner_id,inputs,severity,model) VALUES(%s,%s,%s,%s)",
                    (owner(request,response),json.dumps(inputs),result["predicted_severity"],result["model"]))
        case_id = cur.lastrowid
        cur.executemany("INSERT INTO class_scores VALUES(%s,%s,%s)",
                        [(case_id,int(k),v) for k,v in result.get("severity_probabilities",{}).items()])
    return {"id":case_id,"status":"Pending"}


@router.get("")
def list_cases(request: Request, response: Response):
    with database() as cur:
        cur.execute("SELECT id,created_at,severity,model,status FROM assessments WHERE owner_id=%s ORDER BY id DESC",
                    (owner(request,response),))
        return cur.fetchall()


def require_case(cur, case_id, owner_id):
    cur.execute("SELECT id,created_at,inputs,severity,model,status FROM assessments WHERE id=%s AND owner_id=%s",
                (case_id,owner_id))
    case = cur.fetchone()
    if case is None:
        raise HTTPException(404,"Assessment not found")
    return case


@router.get("/{case_id}")
def read_case(case_id:int, request:Request, response:Response):
    with database() as cur:
        case = require_case(cur,case_id,owner(request,response))
        case["inputs"] = json.loads(case["inputs"])
        cur.execute("SELECT severity_class,probability FROM class_scores WHERE assessment_id=%s",(case_id,))
        case["class_scores"] = {r["severity_class"]:float(r["probability"]) for r in cur.fetchall()}
        return case


class Review(BaseModel):
    status: Literal["Pending","Reviewed"]


@router.patch("/{case_id}")
def review_case(case_id:int, review:Review, request:Request, response:Response):
    with database() as cur:
        owner_id = owner(request,response)
        require_case(cur,case_id,owner_id)
        cur.execute("UPDATE assessments SET status=%s WHERE id=%s AND owner_id=%s",(review.status,case_id,owner_id))
    return {"status":review.status}


@router.delete("/{case_id}")
def delete_case(case_id:int,request:Request,response:Response):
    with database() as cur:
        cur.execute("DELETE FROM assessments WHERE id=%s AND owner_id=%s",(case_id,owner(request,response)))
        if not cur.rowcount:
            raise HTTPException(404,"Assessment not found")
    return {"deleted":case_id}
