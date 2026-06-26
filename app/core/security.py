from datetime import datetime, timedelta, timezone
from typing import Annotated

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from jwt.exceptions import InvalidTokenError
from sqlalchemy.orm import Session

try:
    from pwdlib import PasswordHash
    _password_hash = PasswordHash.recommended()

    def _hash_password_raw(password: str) -> str:
        return _password_hash.hash(password)

    def _verify_password_raw(plain_password: str, hashed_password: str) -> bool:
        return _password_hash.verify(plain_password, hashed_password)

except ModuleNotFoundError:
    # Fallback for local environments that have not installed pwdlib yet.
    # requirements.txt still lists pwdlib; this keeps the app runnable during demos.
    from argon2 import PasswordHasher
    from argon2.exceptions import VerifyMismatchError, VerificationError

    _password_hash = PasswordHasher()

    def _hash_password_raw(password: str) -> str:
        return _password_hash.hash(password)

    def _verify_password_raw(plain_password: str, hashed_password: str) -> bool:
        try:
            return _password_hash.verify(hashed_password, plain_password)
        except (VerifyMismatchError, VerificationError):
            return False

from app.core.config import settings
from app.db import get_db
from app.models.enums import UserRole
from app.models.user import User

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/auth/login")


def hash_password(password: str) -> str:
    return _hash_password_raw(password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    return _verify_password_raw(plain_password, hashed_password)


def create_access_token(subject: str, role: str, expires_delta: timedelta | None = None) -> str:
    expire = datetime.now(timezone.utc) + (expires_delta or timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES))
    payload = {"sub": subject, "role": role, "exp": expire}
    return jwt.encode(payload, settings.SECRET_KEY, algorithm=settings.ALGORITHM)


def authenticate_user(db: Session, email: str, password: str) -> User | None:
    user = db.query(User).filter(User.email == email).first()
    if not user or not user.is_active:
        return None
    if not verify_password(password, user.hashed_password):
        return None
    return user


def get_current_user(token: Annotated[str, Depends(oauth2_scheme)], db: Annotated[Session, Depends(get_db)]) -> User:
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Token tidak valid atau sudah kedaluwarsa",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        user_id = payload.get("sub")
        if user_id is None:
            raise credentials_exception
    except InvalidTokenError as exc:
        raise credentials_exception from exc

    user = db.query(User).filter(User.id == int(user_id)).first()
    if user is None or not user.is_active:
        raise credentials_exception
    return user


def require_roles(*roles: UserRole):
    def checker(current_user: Annotated[User, Depends(get_current_user)]) -> User:
        if current_user.role not in roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Akses ditolak untuk role pengguna ini",
            )
        return current_user

    return checker
