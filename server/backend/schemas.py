from typing import Literal
from pydantic import BaseModel, Field


class MedicineUpdateSchema(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    strength: str = Field(default="", max_length=60)
    dosage: str = Field(default="", max_length=80)
    frequency: str = Field(default="", max_length=80)
    timing: str = Field(default="", max_length=120)
    duration: str = Field(default="", max_length=80)
    instructions: str = Field(default="", max_length=400)
    suggested_times: list[str] = Field(default_factory=list, max_length=6)


class VerifyPrescriptionSchema(BaseModel):
    confirmed_by_user: Literal[True]


class CreateReminderSchema(BaseModel):
    medicine_id: str = Field(min_length=1)
    times: list[str] = Field(min_length=1, max_length=6)
    meal_context: str = Field(default="", max_length=120)


class ConfirmDoseSchema(BaseModel):
    schedule_id: str = Field(min_length=1)
    status: Literal["taken", "not_taken"]
    note: str = Field(default="", max_length=240)
    log_date: str | None = Field(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$")
    confirmed_via: Literal["tap", "voice"] = "tap"


class VoiceGenerateSchema(BaseModel):
    text: str = Field(min_length=1, max_length=2000)
    language: Literal["en", "hi", "te", "ta", "kn", "ml", "mr", "bn"] = "en"


class ProfileUpdateSchema(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    preferred_language: Literal["en", "hi", "te", "ta", "kn", "ml", "mr", "bn"] | None = None


class AssistantAskSchema(BaseModel):
    question: str = Field(min_length=2, max_length=600)
    medicine_hint: str | None = Field(default=None, max_length=120)
    language: Literal["en", "hi", "te", "ta", "kn", "ml", "mr", "bn"] = "en"

