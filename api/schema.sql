CREATE TABLE IF NOT EXISTS assessments (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    owner_id CHAR(64) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    inputs JSON NOT NULL,
    severity TINYINT UNSIGNED NOT NULL CHECK (severity BETWEEN 1 AND 4),
    model VARCHAR(120) NOT NULL,
    status ENUM('Pending','Reviewed') NOT NULL DEFAULT 'Pending',
    INDEX owner_cases (owner_id, id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS class_scores (
    assessment_id BIGINT UNSIGNED NOT NULL,
    severity_class TINYINT UNSIGNED NOT NULL CHECK (severity_class BETWEEN 1 AND 4),
    probability DECIMAL(6,5) NOT NULL CHECK (probability BETWEEN 0 AND 1),
    PRIMARY KEY (assessment_id, severity_class),
    FOREIGN KEY (assessment_id) REFERENCES assessments(id) ON DELETE CASCADE
) ENGINE=InnoDB;
