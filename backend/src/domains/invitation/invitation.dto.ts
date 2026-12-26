export interface InviteState {
  codeHash: string;
  tenantId: string;
  roleId: string;
  invitedBy: string;
  attempts: number;
}
