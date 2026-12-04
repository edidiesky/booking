# Platform Troubleshooting Runbook

This document logs common infrastructure, Kubernetes, and application errors encountered during the development and operation of the Booking Platform, along with their production-grade solutions.

## Table of Contents

1. [Terraform State Locks](#1-terraform-state-locks)
2. [Terraform RDS Engine Version Errors](#2-terraform-rds-engine-version-errors)
3. [Kubectl/Helm Unreachable Cluster](#3-kubectlhelm-unreachable-cluster)
4. [Bitnami Helm Chart ImagePullBackOff](#4-bitnami-helm-chart-imagepullbackoff)
5. [Kubernetes "Too many pods" Scheduling Error](#5-kubernetes-too-many-pods-scheduling-error)
6. [External Secrets API Version Errors](#6-external-secrets-api-version-errors)
7. [Duplicate Output Definitions](#7-duplicate-output-definitions)
8. [EKS Addon Timeout (EBS CSI Driver)](#8-eks-addon-timeout-ebs-csi-driver)
9. [EKS Access Forbidden (kubectl RBAC)](#9-eks-access-forbidden-kubectl-rbac)
10. [RDS Subnet Group VPC Mismatch](#10-rds-subnet-group-vpc-mismatch)
11. [Missing Terraform Outputs](#11-missing-terraform-outputs)
12. [Terraform EKS Access Policy Association 404](#12-terraform-eks-access-policy-association-404)

---

## 1. Terraform State Locks

**Error:** `Error acquiring the state lock... StatusCode: 412, PreconditionFailed`

**Cause:** A previous Terraform operation was interrupted (e.g., Ctrl+C), leaving a stale lock file in the S3 backend or DynamoDB table.

**Solution:** Run the `force-unlock` command with the specific Lock ID provided in the error message.

```bash
terraform force-unlock <LOCK_ID>
```

> **Note:** When prompted, you must type the full word `yes` (not just `y`).

---

## 2. Terraform RDS Engine Version Errors

**Error:** `api error InvalidParameterCombination: Cannot find version 16.3 for postgres`

**Cause:** AWS periodically deprecates older minor versions of database engines, removing them from the catalog for new instance creation.

**Solution:** Modify `modules/postgres/main.tf`. Change `engine_version` to only the major version (e.g., `"16"`) and let AWS automatically pick the latest supported minor version.

```hcl
engine_version = "16"
```

---

## 3. Kubectl/Helm Unreachable Cluster

**Error:** `dial tcp: lookup <endpoint>.gr7.us-east-1.eks.amazonaws.com: no such host`

**Cause:** The local kubeconfig is still pointing to an old EKS cluster endpoint that was destroyed. A new cluster was created with a new endpoint.

**Solution:** Update the local kubeconfig with the new cluster details.

```bash
aws eks update-kubeconfig --name <cluster-name> --region <region>
```

---

## 4. Bitnami Helm Chart ImagePullBackOff

**Error:** `Failed to pull image "docker.io/bitnami/rabbitmq:...": not found` or `Original containers have been substituted for unrecognized ones.`

**Cause:** Bitnami changed their licensing and moved older versioned images to the `bitnamilegacy` repository. The Helm chart attempts to pull from `bitnami/`, which no longer has the image, and the chart's security mechanism blocks the legacy image.

**Solution:** Upgrade the Helm release, override the image repository to `bitnamilegacy`, and bypass the security check.

```bash
helm upgrade <release-name> bitnami/<chart-name> -n <namespace> \
  --set image.repository=bitnamilegacy/<chart-name> \
  --set global.security.allowInsecureImages=true \
  --reuse-values
```

---

## 5. Kubernetes "Too many pods" Scheduling Error

**Error:** `0/1 nodes are available: 1 Too many pods.`

**Cause:** The `t3.small` node has hit its maximum ENI/IP limit for pod assignments (usually around 10-11 pods). It cannot schedule new pods.

**Solution:**

*Immediate dev fix:*

1. Scale down non-critical pods:

   ```bash
   kubectl scale statefulset <name> --replicas=0
   ```

2. Scale up the node group:

   ```bash
   aws eks update-nodegroup-config --cluster-name <name> --nodegroup-name <name> --scaling-config desiredSize=2
   ```

*Permanent fix:* Enable VPC CNI Prefix Delegation in the `aws-node` ConfigMap.

---

## 6. External Secrets API Version Errors

**Error:** `no matches for kind "ExternalSecret" in version "external-secrets.io/v1beta1"`

**Cause:** The External Secrets Operator (ESO) was upgraded via Helm, and it no longer serves the `v1beta1` API. It only supports the stable `v1` API.

**Solution:** Update the `apiVersion` field in all ESO YAML manifests to `v1`.

```yaml
apiVersion: external-secrets.io/v1
kind: ExternalSecret
```

---

## 7. Duplicate Output Definitions

**Error:** `An output named "cluster_name" was already defined at main.tf:70`

**Cause:** Output blocks were defined twice (either duplicated in `main.tf` or split between `main.tf` and `outputs.tf`). Terraform requires output names to be unique per module.

**Solution:** Keep all outputs in a single dedicated `outputs.tf` file and remove any duplicates from `main.tf` or other files.

---

## 8. EKS Addon Timeout (EBS CSI Driver)

**Error:** `waiting for EKS Add-On (aws-ebs-csi-driver) create: timeout while waiting for state to become 'ACTIVE'`

**Cause:** The EBS CSI driver requires an IAM role (IRSA) bound to its service account. Without it, the addon cannot call AWS APIs and gets stuck in `CREATING`.

**Solution:**

1. Force-delete the stuck addon:

   ```bash
   aws eks delete-addon --cluster-name <name> --addon-name aws-ebs-csi-driver
   ```

2. Add the `irsa_ebs_csi` module to Terraform.
3. Pass `service_account_role_arn = module.irsa_ebs_csi.iam_role_arn` to the addon block.
4. Re-apply.

---

## 9. EKS Access Forbidden (kubectl RBAC)

**Error:** `Error from server (Forbidden): nodes is forbidden: User "arn:aws:iam::..." cannot list resource "nodes"`

**Cause:** The IAM user is authenticated to the cluster but lacks Kubernetes RBAC authorization. This happens when `aws_eks_access_entry` and `aws_eks_access_policy_association` were not applied (often due to `-target` gaps).

**Solution:** Run the CLI commands to manually grant access.

```bash
aws eks create-access-entry --cluster-name <name> --principal-arn <your-arn> --type STANDARD

aws eks associate-access-policy --cluster-name <name> --principal-arn <your-arn> \
  --policy-arn arn:aws:eks::aws:cluster-access-policy/AmazonEKSClusterAdminPolicy \
  --access-scope type=cluster
```

---

## 10. RDS Subnet Group VPC Mismatch

**Error:** `InvalidParameterValue: The new Subnets are not in the same Vpc as the existing subnet group`

**Cause:** An old RDS subnet group exists in a previous VPC, but Terraform is trying to update it to use subnets from the new VPC. RDS subnet groups cannot span VPCs.

**Solution:** Remove the old group from state and delete it in AWS, then let Terraform recreate it.

```bash
terraform state rm module.postgres.aws_db_subnet_group.main
aws rds delete-db-subnet-group --db-subnet-group-name <name>
terraform apply
```

---

## 11. Missing Terraform Outputs

**Error:** `terraform output` only displays a few outputs.

**Cause:** Outputs were either not applied to state yet, or they reference attributes that don't exist in the module version (e.g., `module.eks.node_iam_role_arn` doesn't exist in EKS module v21).

**Solution:**

1. Run `terraform apply` (outputs are only written to state on a successful apply).
2. For missing attributes, use a data source (e.g., `data "aws_iam_roles"` for the node role) or reference the correct module path.

---

## 12. Terraform EKS Access Policy Association 404

**Error:** `ResourceNotFoundException: The requested resource does not exist`

**Cause:** Terraform tried to associate a policy to an access entry before the entry was created. This happens when dependencies are not explicit.

**Solution:** Add an explicit dependency in the Terraform resource.

```hcl
resource "aws_eks_access_policy_association" "admin" {
  # ...
  depends_on = [aws_eks_access_entry.admin]
}
```