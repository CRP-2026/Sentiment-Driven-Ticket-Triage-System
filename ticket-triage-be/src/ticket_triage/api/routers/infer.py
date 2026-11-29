"""Remote ABSA inference router serving POST /api/v1/infer for split Cloud-BE + Model-Worker."""

import hmac

from fastapi import APIRouter, Depends, Header, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from ...adapters.security.jwt_provider import PyJwtTokenProvider
from ...adapters.sentiment.http_model import HttpSentimentModel
from ...domain.exceptions import AuthenticationError, AuthorizationError, DomainError
from ...settings import settings
from ..dependencies import get_current_admin
from ..schemas import AspectOut, InferRequestIn, InferResponseOut, InferSentimentOut

router = APIRouter(tags=["Inference"])
_bearer_scheme = HTTPBearer(auto_error=False)


def _require_infer_auth(
    request: Request,
    x_infer_key: str | None = Header(default=None, alias="X-Infer-Key"),
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_scheme),
) -> None:
    expected_key = (
        getattr(request.app.state, "infer_api_key", None) or settings.infer_api_key
    ).strip()
    if expected_key and x_infer_key and hmac.compare_digest(x_infer_key.strip(), expected_key):
        return

    admin_override = request.app.dependency_overrides.get(get_current_admin)
    if admin_override is not None:
        admin_override()
        return

    if credentials and credentials.credentials:
        provider = PyJwtTokenProvider(
            secret_key=settings.jwt_secret_key,
            expire_minutes=settings.jwt_expire_minutes,
        )
        payload = provider.decode_access_token(credentials.credentials)
        if payload.role != "admin":
            raise AuthorizationError("Chỉ quản trị viên mới được phép gọi endpoint inference.")
        return

    raise AuthenticationError("Thiếu X-Infer-Key hoặc Admin JWT hợp lệ.")


@router.post("/infer", response_model=InferResponseOut, dependencies=[Depends(_require_infer_auth)])
def run_inference(payload: InferRequestIn, request: Request) -> InferResponseOut:
    model = getattr(request.app.state, "sentiment_model", None)
    if model is None:
        raise DomainError("Sentiment model chưa được khởi tạo trên Model Worker.")
    if isinstance(model, HttpSentimentModel):
        raise DomainError("Model Worker đang ở chế độ remote; không thể tự gọi đệ quy /api/v1/infer.")

    result = model.predict(payload.text, candidates=payload.candidates)
    return InferResponseOut(
        overall=InferSentimentOut(
            label=result.overall.label,
            confidence=result.overall.confidence,
        ),
        aspects=[
            AspectOut(
                aspect=asp.aspect,
                sentiment=asp.sentiment,
                confidence=asp.confidence,
                terms=list(asp.terms),
            )
            for asp in result.aspects
        ],
        semantic_urgency_level=result.semantic_urgency_level,
        semantic_urgency_confidence=result.semantic_urgency_confidence,
        is_mock=bool(getattr(model, "is_mock", False)),
    )
