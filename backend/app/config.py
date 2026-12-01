from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "AgriConnect AI API"
    database_url: str = "sqlite:///./agriconnect.db"
    # Change this before any deployment. Keep secrets out of Git.
    secret_key: str = "LOCAL-ONLY-CHANGE-THIS-SECRET-KEY"
    access_token_expire_minutes: int = 60 * 12
    frontend_origin: str = "http://localhost:5173"

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


settings = Settings()
