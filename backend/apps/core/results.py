"""
A small Result type so service functions can return `{ok, data}` or
`{ok, error}` exactly like the frontend's `{success, ...} | {success: false, error}`
result unions (see IssueResult/ReturnResult/RenewResult in src/store/loansStore.ts).
Keeping this explicit (rather than raising exceptions for business-rule
rejections) preserves the frontend's "first failing rule wins" semantics and
makes service functions trivial to unit test without an HTTP layer.
"""
from dataclasses import dataclass
from typing import Generic, Optional, TypeVar

T = TypeVar("T")


@dataclass
class ServiceResult(Generic[T]):
    ok: bool
    data: Optional[T] = None
    error: Optional[str] = None

    @classmethod
    def success(cls, data: T) -> "ServiceResult[T]":
        return cls(ok=True, data=data)

    @classmethod
    def failure(cls, error: str) -> "ServiceResult[T]":
        return cls(ok=False, error=error)
