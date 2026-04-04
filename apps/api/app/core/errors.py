from fastapi import HTTPException, status


def api_error(
    status_code: int,
    code: str,
    message: str,
    details: object | None = None,
) -> HTTPException:
    payload = {"error": {"code": code, "message": message}}
    if details is not None:
        payload["error"]["details"] = details
    return HTTPException(status_code=status_code, detail=payload)


UNAUTHORIZED = lambda: api_error(status.HTTP_401_UNAUTHORIZED, "AUTH_UNAUTHORIZED", "Authentication required.")
FORBIDDEN = lambda: api_error(status.HTTP_403_FORBIDDEN, "AUTH_FORBIDDEN", "Missing required role.")
