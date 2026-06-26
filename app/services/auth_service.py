from datetime import timedelta

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import authenticate_user, create_access_token, hash_password, verify_password
from app.models.enums import UserRole
from app.models.user import User
from app.schemas.auth import ChangePasswordRequest, LoginResponse, RegisterRequest


class AuthService:
    @staticmethod
    def register(db: Session, payload: RegisterRequest) -> User:
        email = str(payload.email).lower()
        if db.query(User).filter(User.email == email).first():
            raise HTTPException(status_code=400, detail="Email sudah terdaftar")
        if payload.role == UserRole.admin:
            existing_admin = db.query(User).filter(User.role == UserRole.admin, User.is_active.is_(True)).first()
            if existing_admin:
                raise HTTPException(status_code=400, detail="Akun admin sudah tersedia. Sistem hanya mengizinkan satu akun admin aktif.")
        user = User(name=payload.name, email=email, hashed_password=hash_password(payload.password), role=payload.role)
        db.add(user)
        db.commit()
        db.refresh(user)
        return user

    @staticmethod
    def login(db: Session, email: str, password: str) -> LoginResponse:
        user = authenticate_user(db, email.lower(), password)
        if not user:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Email atau password salah",
                headers={"WWW-Authenticate": "Bearer"},
            )
        token = create_access_token(
            subject=str(user.id),
            role=user.role.value,
            expires_delta=timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES),
        )
        return LoginResponse(access_token=token, role=user.role)

    @staticmethod
    def change_password(db: Session, user: User, payload: ChangePasswordRequest) -> dict[str, str]:
        if not verify_password(payload.current_password, user.hashed_password):
            raise HTTPException(status_code=400, detail="Password saat ini tidak sesuai")
        user.hashed_password = hash_password(payload.new_password)
        db.commit()
        return {"message": "Password berhasil diubah"}

