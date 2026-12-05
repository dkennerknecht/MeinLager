from decimal import Decimal, ROUND_HALF_UP

from app.core.errors import api_error


def ledger_quantity(value: Decimal | float, error_code: str) -> Decimal:
    quantity = Decimal(str(value))
    # Validate the same quantity that NUMERIC(14, 3) will persist.
    if not quantity.is_finite() or quantity.copy_abs() >= Decimal("99999999999.9995"):
        raise api_error(400, error_code, "Quantity is outside the supported range.")
    return quantity.quantize(Decimal("0.001"), rounding=ROUND_HALF_UP)
