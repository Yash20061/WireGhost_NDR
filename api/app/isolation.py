"""Swap a host's security groups for the quarantine group, and put them back.

dry-run (default) only records the change in the database, so the dashboard
can be developed and demoed without AWS. aws calls EC2 for real.
"""
from . import config
from .models import Host


class IsolationError(Exception):
    pass


class DryRunIsolation:
    name = "dry-run"

    def current_groups(self, host: Host) -> list[str]:
        return list(host.sg_ids or [])

    def apply(self, host: Host, group_ids: list[str]) -> None:
        host.sg_ids = list(group_ids)


class AwsIsolation:
    name = "aws"

    def __init__(self) -> None:
        import boto3  # imported lazily so tests and dry-run need no AWS setup

        self.ec2 = boto3.client("ec2", region_name=config.AWS_REGION)

    def current_groups(self, host: Host) -> list[str]:
        if not host.eni_id:
            raise IsolationError(f"{host.name} has no network interface ID configured")
        resp = self.ec2.describe_network_interfaces(NetworkInterfaceIds=[host.eni_id])
        return [g["GroupId"] for g in resp["NetworkInterfaces"][0]["Groups"]]

    def apply(self, host: Host, group_ids: list[str]) -> None:
        self.ec2.modify_network_interface_attribute(NetworkInterfaceId=host.eni_id, Groups=group_ids)
        host.sg_ids = list(group_ids)


def get_backend():
    return AwsIsolation() if config.ISOLATION_BACKEND == "aws" else DryRunIsolation()


def isolate(host: Host, backend) -> list[str]:
    if host.status == "isolated":
        raise IsolationError(f"{host.name} is already isolated")
    original = backend.current_groups(host)
    host.original_sg_ids = original  # saved before the change so restore always works
    backend.apply(host, [config.QUARANTINE_SG_ID])
    host.status = "isolated"
    return original


def restore(host: Host, backend) -> list[str]:
    if host.status != "isolated" or not host.original_sg_ids:
        raise IsolationError(f"{host.name} is not isolated")
    original = list(host.original_sg_ids)
    backend.apply(host, original)
    host.original_sg_ids = None
    host.status = "compromised"  # still under investigation; an analyst clears it later
    return original
