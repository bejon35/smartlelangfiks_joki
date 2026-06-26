from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime, timezone
from math import ceil


@dataclass(frozen=True)
class PriceRecommendation:
    min_price: float
    recommended_price: float
    max_price: float
    recommended_unit_price: float
    confidence: float
    explanation: str


BASE_PRICE_PER_KG = {
    "cabai": 36000,
    "beras": 13000,
    "padi": 7200,
    "jagung": 6500,
    "bawang": 33000,
    "kentang": 15000,
    "tomat": 9000,
    "kopi": 68000,
    "sayur": 11000,
    "buah": 16000,
}

GRADE_FACTOR = {
    "premium": 1.18,
    "super": 1.15,
    "a": 1.12,
    "b": 1.00,
    "c": 0.88,
    "sortir": 0.82,
}

UNIT_TO_KG = {
    "kg": 1,
    "kilogram": 1,
    "kuintal": 100,
    "kwintal": 100,
    "ton": 1000,
    "karung": 25,
    "ikat": 0.25,
}


def round_to_nearest_1000(value: float) -> float:
    return float(ceil(value / 1000) * 1000)


def quantity_to_kg(quantity: float, unit: str = "kg") -> float:
    factor = UNIT_TO_KG.get((unit or "kg").lower(), 1)
    return float(quantity or 0) * factor


def _base_price_for_category(category: str) -> tuple[str, float]:
    value = (category or "").lower()
    for keyword, price in BASE_PRICE_PER_KG.items():
        if keyword in value:
            return keyword, float(price)
    return "umum", 15000.0


def _freshness_factor(harvest_date: date | datetime | None) -> tuple[float, str]:
    if not harvest_date:
        return 1.0, "tanggal panen tidak diisi"
    harvest = harvest_date.date() if isinstance(harvest_date, datetime) else harvest_date
    today = datetime.now(timezone.utc).date()
    age_days = max((today - harvest).days, 0)
    if age_days <= 1:
        return 1.08, "panen sangat segar"
    if age_days <= 3:
        return 1.03, "panen masih segar"
    if age_days <= 7:
        return 0.98, "panen mendekati satu minggu"
    return 0.90, "panen lebih dari satu minggu"


def recommend_price(
    *,
    category: str,
    quantity: float = 1,
    unit: str = "kg",
    quality_grade: str | None = "A",
    harvest_date: date | datetime | None = None,
) -> PriceRecommendation:
    category_key, base_per_kg = _base_price_for_category(category)
    qty_kg = max(quantity_to_kg(quantity, unit), 1)
    grade_key = (quality_grade or "B").strip().lower()
    grade_factor = GRADE_FACTOR.get(grade_key, 1.0)
    fresh_factor, fresh_note = _freshness_factor(harvest_date)
    volume_factor = 0.96 if qty_kg >= 500 else 0.98 if qty_kg >= 250 else 1.0

    unit_price = base_per_kg * grade_factor * fresh_factor * volume_factor
    recommended_total = round_to_nearest_1000(unit_price * qty_kg)
    min_total = round_to_nearest_1000(recommended_total * 0.85)
    max_total = round_to_nearest_1000(recommended_total * 1.15)
    confidence = 0.80 if category_key != "umum" else 0.62
    explanation = (
        f"Estimasi berbasis kategori {category_key}, grade {quality_grade or 'B'}, "
        f"volume setara {qty_kg:,.2f} kg, dan faktor kesegaran: {fresh_note}. "
        "Rentang harga ini hanya merupakan acuan pasar; harga pembuka akhir tetap ditentukan oleh penjual."
    )
    return PriceRecommendation(
        min_price=min_total,
        recommended_price=recommended_total,
        max_price=max_total,
        recommended_unit_price=round_to_nearest_1000(unit_price),
        confidence=confidence,
        explanation=explanation,
    )
