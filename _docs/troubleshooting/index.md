# Platform Troubleshooting Runbook

This document logs common infrastructure, Kubernetes, and application errors encountered during the development and operation of the Booking Platform, along with their production-grade solutions.

## Table of Contents
1. [Terraform State Locks](#1-terraform-state-locks)
2. [Terraform RDS Engine Version Errors](#2-terraform-rds-engine-version-errors)
3. [Kubectl/Helm Unreachable Cluster](#3-kubectlhelm-unreachable-cluster)
4. [Bitnami Helm Chart ImagePullBackOff](#4-bitnami-helm-chart-imagepullbackoff)
5. [Kubernetes "Too many pods" Scheduling Error](#5-kubernetes-too-many-pods-scheduling-error)
6. [External Secrets API Version Errors](#6-external-secrets-api-version-errors)

---

### 1. Terraform State Locks
**Error:** `Error acquiring the state lock... StatusCode: 412, PreconditionFailed`
**Cause:** A previous Terraform operation was interrupted (e.g., Ctrl+C) leaving a stale lock file in the S3 backend or DynamoDB table.
**Solution:**
Run the `force-unlock` command with the specific Lock ID provided in the error message.
```bash
terraform force-unlock <LOCK_ID>
```

### 5. Kubernetes "Too many pods" Scheduling Error
**Error:** `0/1 nodes are available: 1 Too many pods.`
**Cause:**  The t3.small node has hit its maximum ENI/IP limit for pod assignments (usually around 10-11 pods). It cannot schedule new pods.
**Solution:**
For immediate fix:
1. Scale down non-critical pods: kubectl scale statefulset <name> --replicas=0

2. Scale up the node group:
 `aws eks update-nodegroup-config --cluster-name <name> --nodegroup-name <name> --scaling-config desiredSize=2`
For a permanent fix: Enable VPC CNI Prefix Delegation in the aws-node ConfigMap.

