from pydantic import BaseModel, EmailStr, Field, field_validator, model_validator

from app.models.enums import UserRole


_ROLE_ALIASES = {"seller": UserRole.petani, "buyer": UserRole.pembeli, "petani": UserRole.petani, "pembeli": UserRole.pembeli, "admin": UserRole.admin}


class RegisterRequest(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    role: UserRole = UserRole.pembeli

    @field_validator("role", mode="before")
    @classmethod
    def normalize_role(cls, value):
        if isinstance(value, str):
            normalized = _ROLE_ALIASES.get(value.lower())
            if normalized:
                return normalized
        return value


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(min_length=8, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)
    confirm_password: str = Field(min_length=8, max_length=128)

    @model_validator(mode="after")
    def validate_passwords(self):
        if self.new_password != self.confirm_password:
            raise ValueError("Konfirmasi password baru tidak sama")
        if self.current_password == self.new_password:
            raise ValueError("Password baru harus berbeda dari password saat ini")
        return self


class MessageResponse(BaseModel):
    message: str


class LoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    role: UserRole


class UserResponse(BaseModel):
    id: int
    name: str
    email: str
    role: UserRole
    is_active: bool

    model_config = {"from_attributes": True}
