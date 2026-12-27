from datetime import datetime, timedelta, timezone
from decimal import Decimal
from uuid import uuid4

import jwt
from fastapi.testclient import TestClient

from app.core.config import settings
from tests.conftest import bank_account, register


def tx_body(account_id: str, amount: str = "100.00", **extra) -> dict:
    return {"account_id": account_id, "amount": amount, "client_transaction_id": str(uuid4()), **extra}


def test_registration_creates_cash_account(client: TestClient) -> None:
    data, headers = register(client)
    assert data["default_account"]["account_type"] == "CASH"
    assert data["default_account"]["account_name"] == "Cash"
    assert "password_hash" not in data["user"]
    assert len(client.get("/accounts", headers=headers).json()["items"]) == 1


def test_login_and_me(client: TestClient) -> None:
    register(client)
    login = client.post("/auth/login", json={"identifier": "ALICE", "password": "correct horse battery staple"})
    assert login.status_code == 200
    assert client.get("/auth/me", headers={"Authorization": f"Bearer {login.json()['access_token']}"}).json()["username"] == "alice"
    assert client.post("/auth/login", json={"identifier": "alice", "password": "wrong password"}).status_code == 401


def test_login_remember_me_controls_server_issued_jwt_expiration(client: TestClient) -> None:
    register(client)
    standard = client.post("/auth/login", json={"identifier": "alice", "password": "correct horse battery staple"})
    remembered = client.post("/auth/login", json={"identifier": "alice", "password": "correct horse battery staple", "remember_me": True})
    assert standard.status_code == 200
    assert remembered.status_code == 200

    secret = settings.jwt_secret_key.get_secret_value()
    now = datetime.now(timezone.utc).timestamp()
    normal_exp = jwt.decode(standard.json()["access_token"], secret, algorithms=[settings.jwt_algorithm])["exp"]
    remembered_exp = jwt.decode(remembered.json()["access_token"], secret, algorithms=[settings.jwt_algorithm])["exp"]
    assert settings.access_token_expire_minutes * 60 - 5 <= normal_exp - now <= settings.access_token_expire_minutes * 60 + 1
    assert 30 * 24 * 60 * 60 - 5 <= remembered_exp - now <= 30 * 24 * 60 * 60 + 1


def test_expired_jwt_is_rejected_for_protected_requests(client: TestClient) -> None:
    registered, _ = register(client)
    secret = settings.jwt_secret_key.get_secret_value()
    token = jwt.encode(
        {"sub": registered["user"]["id"], "exp": datetime.now(timezone.utc) - timedelta(seconds=1)},
        secret,
        algorithm=settings.jwt_algorithm,
    )
    response = client.get("/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert response.status_code == 401


def test_multiple_bank_accounts_and_duplicate_name(client: TestClient) -> None:
    _, headers = register(client)
    assert bank_account(client, headers, "Checking")["account_type"] == "BANK"
    assert bank_account(client, headers, "Savings")["account_name"] == "Savings"
    duplicate = client.post("/accounts", headers=headers, json={"account_name": "checking"})
    assert duplicate.status_code == 409


def test_renaming_bank_account_preserves_id_and_transaction_history(client: TestClient) -> None:
    _, headers = register(client)
    bank = bank_account(client, headers, "Before Rename")
    assert client.post("/transactions/income", headers=headers, json=tx_body(bank["id"], "120.00")).status_code == 201

    renamed = client.patch(f"/accounts/{bank['id']}", headers=headers, json={"account_name": "  After Rename  "})

    assert renamed.status_code == 200
    assert renamed.json()["id"] == bank["id"]
    assert renamed.json()["account_name"] == "After Rename"
    history = client.get("/transactions", headers=headers, params={"account_id": bank["id"]}).json()
    assert history["total"] == 1
    assert history["items"][0]["account_id"] == bank["id"]
    renamed_account = next(account for account in client.get("/accounts", headers=headers).json()["items"] if account["id"] == bank["id"])
    assert Decimal(renamed_account["balance"]) == Decimal("120.00")


def test_cash_account_cannot_be_deleted(client: TestClient) -> None:
    _, headers = register(client)
    cash = client.get("/accounts", headers=headers).json()["items"][0]
    response = client.delete(f"/accounts/{cash['id']}", headers=headers)
    assert response.status_code == 400
    assert client.get("/accounts", headers=headers).json()["items"][0]["id"] == cash["id"]


def test_bank_account_with_nonzero_balance_cannot_be_deleted(client: TestClient) -> None:
    _, headers = register(client)
    bank = bank_account(client, headers)
    assert client.post("/transactions/income", headers=headers, json=tx_body(bank["id"], "75.00")).status_code == 201

    deleted = client.delete(f"/accounts/{bank['id']}", headers=headers)
    deactivated = client.patch(f"/accounts/{bank['id']}", headers=headers, json={"is_active": False})

    assert deleted.status_code == 409
    assert deactivated.status_code == 200
    assert any(account["id"] == bank["id"] and not account["is_active"] for account in client.get("/accounts", headers=headers).json()["items"])


def test_zero_balance_account_with_history_is_archived_without_deleting_records(client: TestClient) -> None:
    _, headers = register(client)
    bank = bank_account(client, headers)
    assert client.post("/transactions/income", headers=headers, json=tx_body(bank["id"], "75.00")).status_code == 201
    assert client.post("/transactions/expense", headers=headers, json=tx_body(bank["id"], "75.00")).status_code == 201

    response = client.delete(f"/accounts/{bank['id']}", headers=headers)

    assert response.status_code == 200
    assert response.json()["deactivated"] is True
    assert response.json()["deleted"] is False
    stored = next(account for account in client.get("/accounts", headers=headers).json()["items"] if account["id"] == bank["id"])
    assert stored["is_active"] is False
    history = client.get("/transactions", headers=headers, params={"account_id": bank["id"]}).json()
    assert history["total"] == 2


def test_empty_zero_balance_bank_account_can_be_deleted(client: TestClient) -> None:
    _, headers = register(client)
    bank = bank_account(client, headers)
    response = client.delete(f"/accounts/{bank['id']}", headers=headers)
    assert response.status_code == 200
    assert response.json()["deleted"] is True
    assert all(account["id"] != bank["id"] for account in client.get("/accounts", headers=headers).json()["items"])


def test_account_delete_cannot_access_another_users_account(client: TestClient) -> None:
    _, alice = register(client, "alice")
    _, bobby = register(client, "bobby")
    bank = bank_account(client, bobby)
    assert client.delete(f"/accounts/{bank['id']}", headers=alice).status_code == 404
    assert any(account["id"] == bank["id"] for account in client.get("/accounts", headers=bobby).json()["items"])


def test_income_and_expense_create_transactions(client: TestClient) -> None:
    _, headers = register(client)
    cash_id = client.get("/accounts", headers=headers).json()["items"][0]["id"]
    income = client.post("/transactions/income", headers=headers, json=tx_body(cash_id, "250.25"))
    expense = client.post("/transactions/expense", headers=headers, json=tx_body(cash_id, "40.10"))
    assert income.status_code == 201
    assert expense.status_code == 201
    assert Decimal(client.get("/dashboard", headers=headers).json()["cash_balance"]) == Decimal("210.15")


def test_dashboard_calculates_cash_bank_total_from_transactions(client: TestClient) -> None:
    _, headers = register(client)
    accounts = client.get("/accounts", headers=headers).json()["items"]
    bank = bank_account(client, headers, "Salary")
    assert client.post("/transactions/income", headers=headers, json=tx_body(accounts[0]["id"], "12.34")).status_code == 201
    assert client.post("/transactions/income", headers=headers, json=tx_body(bank["id"], "900.00")).status_code == 201
    assert client.post("/transactions/expense", headers=headers, json=tx_body(bank["id"], "50.00")).status_code == 201
    result = client.get("/dashboard", headers=headers).json()
    assert Decimal(result["cash_balance"]) == Decimal("12.34")
    assert Decimal(result["bank_balance"]) == Decimal("850.00")
    assert Decimal(result["total_balance"]) == Decimal("862.34")
    assert len(result["recent_transactions"]) == 3


def test_transaction_summary_classifies_lending_repayments_and_excludes_transfers(client: TestClient) -> None:
    _, headers = register(client)
    cash_id = client.get("/accounts", headers=headers).json()["items"][0]["id"]
    bank = bank_account(client, headers, "Transfer Bank")
    assert client.post("/transactions/income", headers=headers, json=tx_body(cash_id, "100.00")).status_code == 201
    assert client.post("/transactions/expense", headers=headers, json=tx_body(cash_id, "30.00")).status_code == 201
    lent_out = client.post("/loans", headers=headers, json={"person_name": "Sam", "direction": "LEND_TO", **tx_body(cash_id, "10.00")}).json()
    borrowed = client.post("/loans", headers=headers, json={"person_name": "Pat", "direction": "LEND_FROM", **tx_body(cash_id, "20.00")}).json()
    assert client.post(f"/loans/{lent_out['id']}/repay", headers=headers, json=tx_body(cash_id, "5.00")).status_code == 201
    assert client.post(f"/loans/{borrowed['id']}/repay", headers=headers, json=tx_body(cash_id, "7.00")).status_code == 201
    transfer = client.post("/transfers", headers=headers, json={"source_account_id": cash_id, "destination_account_id": bank["id"], "amount": "20.00", "client_transaction_id": str(uuid4())})
    assert transfer.status_code == 201

    summary = client.get("/transactions/summary", headers=headers)

    assert summary.status_code == 200
    assert summary.json() == {"total_transactions": 7, "total_income": "125.00", "total_expenses": "47.00", "total_transfers": 1}


def test_transaction_list_filters_search_type_account_and_dates(client: TestClient) -> None:
    from datetime import datetime, timezone

    _, headers = register(client)
    cash_id = client.get("/accounts", headers=headers).json()["items"][0]["id"]
    bank = bank_account(client, headers, "Filtered Bank")
    today = datetime.now(timezone.utc).date().isoformat()
    earlier = datetime.now(timezone.utc).replace(year=datetime.now(timezone.utc).year - 1).isoformat()
    assert client.post("/transactions/income", headers=headers, json={**tx_body(cash_id, "10.00", note="Salary bonus"), "transaction_date": f"{today}T12:00:00Z"}).status_code == 201
    assert client.post("/transactions/expense", headers=headers, json={**tx_body(bank["id"], "5.00", note="Market visit"), "transaction_date": earlier}).status_code == 201

    search = client.get("/transactions", headers=headers, params={"search": "SALARY"}).json()
    assert search["total"] == 1
    assert search["items"][0]["note"] == "Salary bonus"
    account = client.get("/transactions", headers=headers, params={"account_id": bank["id"]}).json()
    assert account["total"] == 1
    expense = client.get("/transactions", headers=headers, params={"transaction_type": "EXPENSE"}).json()
    assert expense["total"] == 1
    date_filtered = client.get("/transactions", headers=headers, params={"start_date": today, "end_date": today}).json()
    assert date_filtered["total"] == 1
    assert client.get("/transactions", headers=headers, params={"start_date": today, "end_date": "2020-01-01"}).status_code == 422


def test_transfer_is_returned_when_filtering_its_destination_account(client: TestClient) -> None:
    _, headers = register(client)
    cash_id = client.get("/accounts", headers=headers).json()["items"][0]["id"]
    bank = bank_account(client, headers, "Destination Bank")
    assert client.post("/transactions/income", headers=headers, json=tx_body(cash_id, "60.00")).status_code == 201
    transfer = client.post("/transfers", headers=headers, json={"source_account_id": cash_id, "destination_account_id": bank["id"], "amount": "20.00", "client_transaction_id": str(uuid4())})
    assert transfer.status_code == 201

    result = client.get("/transactions", headers=headers, params={"account_id": bank["id"], "transaction_type": "TRANSFER"}).json()

    assert result["total"] == 1
    assert result["items"][0]["destination_account_id"] == bank["id"]


def test_transaction_pagination_preserves_total_and_limits_results(client: TestClient) -> None:
    _, headers = register(client)
    cash_id = client.get("/accounts", headers=headers).json()["items"][0]["id"]
    for amount in ("1.00", "2.00", "3.00"):
        assert client.post("/transactions/income", headers=headers, json=tx_body(cash_id, amount)).status_code == 201

    first_page = client.get("/transactions", headers=headers, params={"skip": 0, "limit": 2}).json()
    second_page = client.get("/transactions", headers=headers, params={"skip": 2, "limit": 2}).json()

    assert first_page["total"] == second_page["total"] == 3
    assert len(first_page["items"]) == 2
    assert len(second_page["items"]) == 1
    assert set(item["id"] for item in first_page["items"]).isdisjoint(item["id"] for item in second_page["items"])


def test_lend_to_deducts_account_and_creates_outstanding(client: TestClient) -> None:
    _, headers = register(client)
    cash_id = client.get("/accounts", headers=headers).json()["items"][0]["id"]
    response = client.post("/loans", headers=headers, json={"person_name": "Sam", "direction": "LEND_TO", **tx_body(cash_id, "80.00")})
    assert response.status_code == 201, response.text
    assert Decimal(response.json()["outstanding_amount"]) == Decimal("80.00")
    assert Decimal(client.get("/dashboard", headers=headers).json()["cash_balance"]) == Decimal("-80.00")


def test_lend_from_adds_to_account(client: TestClient) -> None:
    _, headers = register(client)
    cash_id = client.get("/accounts", headers=headers).json()["items"][0]["id"]
    response = client.post("/loans", headers=headers, json={"person_name": "Sam", "direction": "LEND_FROM", **tx_body(cash_id, "80.00")})
    assert response.status_code == 201, response.text
    assert Decimal(client.get("/dashboard", headers=headers).json()["cash_balance"]) == Decimal("80.00")


def test_same_person_can_have_both_lending_directions(client: TestClient) -> None:
    _, headers = register(client)
    cash_id = client.get("/accounts", headers=headers).json()["items"][0]["id"]
    lend_to = client.post("/loans", headers=headers, json={"person_name": "Sam", "direction": "LEND_TO", **tx_body(cash_id, "10.00")})
    lend_from = client.post("/loans", headers=headers, json={"person_name": "sam", "direction": "LEND_FROM", **tx_body(cash_id, "20.00")})
    assert lend_to.status_code == 201
    assert lend_from.status_code == 201
    assert lend_to.json()["person_id"] == lend_from.json()["person_id"]
    assert lend_to.json()["id"] != lend_from.json()["id"]


def test_more_reuses_existing_loan_relationship(client: TestClient) -> None:
    _, headers = register(client)
    cash_id = client.get("/accounts", headers=headers).json()["items"][0]["id"]
    created = client.post("/loans", headers=headers, json={"person_name": "Sam", "direction": "LEND_TO", **tx_body(cash_id, "80.00")}).json()
    more = client.post(f"/loans/{created['id']}/more", headers=headers, json=tx_body(cash_id, "20.00"))
    assert more.status_code == 201, more.text
    assert more.json()["loan_id"] == created["id"]
    assert Decimal(client.get(f"/loans/{created['id']}", headers=headers).json()["outstanding_amount"]) == Decimal("100.00")
    assert len(client.get(f"/loans/{created['id']}/history", headers=headers).json()["items"]) == 2


def test_partial_repayment(client: TestClient) -> None:
    _, headers = register(client)
    cash_id = client.get("/accounts", headers=headers).json()["items"][0]["id"]
    loan = client.post("/loans", headers=headers, json={"person_name": "Sam", "direction": "LEND_TO", **tx_body(cash_id, "100.00")}).json()
    repayment = client.post(f"/loans/{loan['id']}/repay", headers=headers, json=tx_body(cash_id, "30.00"))
    assert repayment.status_code == 201, repayment.text
    assert repayment.json()["transaction_type"] == "LEND_TO_REPAYMENT"
    assert Decimal(client.get(f"/loans/{loan['id']}", headers=headers).json()["outstanding_amount"]) == Decimal("70.00")


def test_full_repayment(client: TestClient) -> None:
    _, headers = register(client)
    cash_id = client.get("/accounts", headers=headers).json()["items"][0]["id"]
    loan = client.post("/loans", headers=headers, json={"person_name": "Sam", "direction": "LEND_FROM", **tx_body(cash_id, "100.00")}).json()
    repayment = client.post(f"/loans/{loan['id']}/repay", headers=headers, json=tx_body(cash_id, "100.00"))
    assert repayment.status_code == 201
    assert repayment.json()["transaction_type"] == "LEND_FROM_REPAYMENT"
    assert Decimal(client.get(f"/loans/{loan['id']}", headers=headers).json()["outstanding_amount"]) == Decimal("0.00")


def test_over_repayment_is_rejected(client: TestClient) -> None:
    _, headers = register(client)
    cash_id = client.get("/accounts", headers=headers).json()["items"][0]["id"]
    loan = client.post("/loans", headers=headers, json={"person_name": "Sam", "direction": "LEND_TO", **tx_body(cash_id, "20.00")}).json()
    response = client.post(f"/loans/{loan['id']}/repay", headers=headers, json=tx_body(cash_id, "20.01"))
    assert response.status_code == 422
    assert Decimal(client.get(f"/loans/{loan['id']}", headers=headers).json()["outstanding_amount"]) == Decimal("20.00")


def test_settled_loan_can_be_deleted_with_its_history(client: TestClient) -> None:
    _, headers = register(client)
    cash_id = client.get("/accounts", headers=headers).json()["items"][0]["id"]
    created = client.post("/loans", headers=headers, json={"person_name": "Taylor", "direction": "LEND_TO", "account_id": cash_id, "amount": "75.00", "client_transaction_id": str(uuid4())})
    assert created.status_code == 201, created.text
    loan_id = created.json()["id"]
    repaid = client.post(f"/loans/{loan_id}/repay", headers=headers, json={"account_id": cash_id, "amount": "75.00", "client_transaction_id": str(uuid4())})
    assert repaid.status_code == 201, repaid.text
    assert Decimal(client.get(f"/loans/{loan_id}", headers=headers).json()["outstanding_amount"]) == Decimal("0.00")

    deleted = client.delete(f"/loans/{loan_id}", headers=headers)

    assert deleted.status_code == 204
    assert client.get("/loans", headers=headers).json()["items"] == []
    assert client.get("/transactions", headers=headers).json()["total"] == 0
    assert Decimal(client.get("/dashboard", headers=headers).json()["cash_balance"]) == Decimal("0.00")


def test_loan_with_outstanding_cannot_be_deleted_and_owner_is_enforced(client: TestClient) -> None:
    _, alice = register(client, "alice")
    _, bob = register(client, "bobby")
    cash_id = client.get("/accounts", headers=alice).json()["items"][0]["id"]
    created = client.post("/loans", headers=alice, json={"person_name": "Taylor", "direction": "LEND_TO", "account_id": cash_id, "amount": "75.00", "client_transaction_id": str(uuid4())})
    assert created.status_code == 201, created.text
    loan_id = created.json()["id"]

    assert client.delete(f"/loans/{loan_id}", headers=alice).status_code == 409
    assert client.delete(f"/loans/{loan_id}", headers=bob).status_code == 404
    assert client.get(f"/loans/{loan_id}", headers=alice).status_code == 200
    assert client.delete(f"/loans/{loan_id}").status_code == 401


def test_users_cannot_access_other_users_accounts_or_transactions(client: TestClient) -> None:
    _, alice = register(client, "alice")
    _, bob = register(client, "bobby")
    bob_cash = client.get("/accounts", headers=bob).json()["items"][0]["id"]
    assert client.get(f"/accounts/{bob_cash}", headers=alice).status_code == 404
    assert client.post("/transactions/income", headers=alice, json=tx_body(bob_cash)).status_code == 404
    assert client.get("/loans", headers=alice).json()["items"] == []


def test_duplicate_offline_client_transaction_is_rejected(client: TestClient) -> None:
    _, headers = register(client)
    cash_id = client.get("/accounts", headers=headers).json()["items"][0]["id"]
    client_id = str(uuid4())
    first = client.post("/transactions/income", headers=headers, json=tx_body(cash_id, client_transaction_id=client_id))
    second = client.post("/transactions/income", headers=headers, json=tx_body(cash_id, client_transaction_id=client_id))
    assert first.status_code == 201
    assert second.status_code == 409


def test_transaction_pagination_and_latest_first(client: TestClient) -> None:
    _, headers = register(client)
    cash_id = client.get("/accounts", headers=headers).json()["items"][0]["id"]
    for day, amount in (("2026-01-01T10:00:00Z", "1.00"), ("2026-01-02T10:00:00Z", "2.00"), ("2026-01-03T10:00:00Z", "3.00")):
        response = client.post("/transactions/income", headers=headers, json=tx_body(cash_id, amount, transaction_date=day))
        assert response.status_code == 201
    page = client.get("/transactions?skip=1&limit=1", headers=headers).json()
    assert page["total"] == 3
    assert page["skip"] == 1
    assert page["limit"] == 1
    assert len(page["items"]) == 1
    assert Decimal(page["items"][0]["amount"]) == Decimal("2.00")


def test_account_can_be_deactivated_but_history_is_preserved(client: TestClient) -> None:
    _, headers = register(client)
    bank = bank_account(client, headers)
    tx = client.post("/transactions/income", headers=headers, json=tx_body(bank["id"])).json()
    response = client.patch(f"/accounts/{bank['id']}", headers=headers, json={"is_active": False})
    assert response.status_code == 200
    assert response.json()["is_active"] is False
    assert client.get(f"/transactions/{tx['id']}", headers=headers).status_code == 200
    assert client.post("/transactions/income", headers=headers, json=tx_body(bank["id"])).status_code == 400
