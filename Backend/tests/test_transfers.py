from decimal import Decimal
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from tests.conftest import bank_account, register


def transaction_body(account_id: str, amount: str = "1000.00") -> dict:
    return {"account_id": account_id, "amount": amount, "client_transaction_id": str(uuid4())}


def transfer_body(source_id: str, destination_id: str, amount: str = "250.00", **extra) -> dict:
    return {
        "source_account_id": source_id,
        "destination_account_id": destination_id,
        "amount": amount,
        "client_transaction_id": str(uuid4()),
        **extra,
    }


@pytest.mark.parametrize("source_kind,destination_kind", [("CASH", "BANK"), ("BANK", "CASH"), ("BANK", "BANK")])
def test_transfer_updates_source_destination_and_keeps_total(client: TestClient, source_kind: str, destination_kind: str) -> None:
    _, headers = register(client)
    cash = client.get("/accounts", headers=headers).json()["items"][0]
    first_bank = bank_account(client, headers, "First Bank")
    second_bank = bank_account(client, headers, "Second Bank")
    by_type = {"CASH": [cash], "BANK": [first_bank, second_bank]}
    source = by_type[source_kind][0]
    destination = next(account for account in by_type[destination_kind] if account["id"] != source["id"])

    assert client.post("/transactions/income", headers=headers, json=transaction_body(source["id"])).status_code == 201
    response = client.post("/transfers", headers=headers, json=transfer_body(source["id"], destination["id"], note="Move savings"))

    assert response.status_code == 201, response.text
    result = response.json()
    assert result["source_account_id"] == source["id"]
    assert result["destination_account_id"] == destination["id"]
    assert result["note"] == "Move savings"
    assert result["id"]

    updated_accounts = {account["id"]: account for account in client.get("/accounts", headers=headers).json()["items"]}
    assert Decimal(updated_accounts[source["id"]]["balance"]) == Decimal("750.00")
    assert Decimal(updated_accounts[destination["id"]]["balance"]) == Decimal("250.00")
    dashboard = client.get("/dashboard", headers=headers).json()
    assert Decimal(dashboard["total_balance"]) == Decimal("1000.00")
    transfers = [item for item in dashboard["recent_transactions"] if item["transaction_type"] == "TRANSFER"]
    assert len(transfers) == 1
    assert transfers[0]["destination_account_id"] == destination["id"]


def test_transfer_rejects_insufficient_balance_without_persisting(client: TestClient) -> None:
    _, headers = register(client)
    cash = client.get("/accounts", headers=headers).json()["items"][0]
    bank = bank_account(client, headers)
    response = client.post("/transfers", headers=headers, json=transfer_body(cash["id"], bank["id"], "1.00"))
    assert response.status_code == 422
    assert response.json()["detail"] == "Insufficient source account balance"
    assert client.get("/transactions", headers=headers).json()["total"] == 0


def test_transfer_rejects_same_account(client: TestClient) -> None:
    _, headers = register(client)
    cash = client.get("/accounts", headers=headers).json()["items"][0]
    response = client.post("/transfers", headers=headers, json=transfer_body(cash["id"], cash["id"], "1.00"))
    assert response.status_code == 422


@pytest.mark.parametrize("amount", ["0", "-1.00"])
def test_transfer_rejects_non_positive_amount(client: TestClient, amount: str) -> None:
    _, headers = register(client)
    cash = client.get("/accounts", headers=headers).json()["items"][0]
    bank = bank_account(client, headers)
    response = client.post("/transfers", headers=headers, json=transfer_body(cash["id"], bank["id"], amount))
    assert response.status_code == 422


def test_transfer_rejects_another_users_account(client: TestClient) -> None:
    _, alice = register(client, "alice")
    _, bob = register(client, "bobby")
    alice_cash = client.get("/accounts", headers=alice).json()["items"][0]
    bob_cash = client.get("/accounts", headers=bob).json()["items"][0]
    bank = bank_account(client, alice, "Alice Bank")
    assert client.post("/transactions/income", headers=alice, json=transaction_body(alice_cash["id"])).status_code == 201

    response = client.post("/transfers", headers=alice, json=transfer_body(alice_cash["id"], bob_cash["id"]))
    assert response.status_code == 404
    assert client.get("/transactions", headers=alice).json()["total"] == 1
    assert bank["id"] != bob_cash["id"]


def test_transfer_duplicate_client_id_does_not_apply_twice(client: TestClient) -> None:
    _, headers = register(client)
    cash = client.get("/accounts", headers=headers).json()["items"][0]
    bank = bank_account(client, headers)
    assert client.post("/transactions/income", headers=headers, json=transaction_body(cash["id"])).status_code == 201
    body = transfer_body(cash["id"], bank["id"], "250.00")

    first = client.post("/transfers", headers=headers, json=body)
    duplicate = client.post("/transfers", headers=headers, json=body)

    assert first.status_code == 201
    assert duplicate.status_code == 409
    accounts = {account["id"]: account for account in client.get("/accounts", headers=headers).json()["items"]}
    assert Decimal(accounts[cash["id"]]["balance"]) == Decimal("750.00")
    assert Decimal(accounts[bank["id"]]["balance"]) == Decimal("250.00")
    assert client.get("/transactions", headers=headers).json()["total"] == 2

