from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application configuration loaded from environment variables or defaults."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    APP_NAME: str = "HookPulse"
    DATABASE_URL: str = "sqlite+aiosqlite:///./hookpulse_dev.db"
    REDIS_URL: str = "redis://localhost:6379/0"
    KAFKA_BOOTSTRAP_SERVERS: str = "localhost:19092"
    KAFKA_TOPIC_HIGH: str = "hookpulse.events.high"
    KAFKA_TOPIC_NORMAL: str = "hookpulse.events.normal"
    USE_IN_MEMORY_INFRA: bool = True

    JWT_SECRET: str = "hookpulse-dev-secret-key-change-in-prod"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24

    DEFAULT_MAX_RETRIES: int = 5
    CIRCUIT_BREAKER_FAILURE_THRESHOLD: int = 5
    CIRCUIT_BREAKER_RECOVERY_SECONDS: int = 20


settings = Settings()
