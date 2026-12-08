data "aws_iam_role" "node_group" {
  name = "general-eks-node-group-ee6ceb1e5524c30407ca494e59"
}

output "node_iam_role_arn" {
  value = data.aws_iam_role.node_group.arn
}