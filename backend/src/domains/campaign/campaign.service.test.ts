import { describe, it, expect, jest, beforeEach } from "@jest/globals";
import { campaignService } from "./campaign.service";
import { campaignRepository } from "./campaign.repository";
import { audienceResolver } from "../audience/audience.resolver";

jest.mock("./campaign.repository", () => ({
  campaignRepository: {
    findById: jest.fn(), listTemplates: jest.fn(), snapshotRecipients: jest.fn(), updateStatus: jest.fn(),
  },
}));
jest.mock("../audience/audience.resolver", () => ({ audienceResolver: { resolve: jest.fn(), preview: jest.fn() } }));
jest.mock("../../utils/logger", () => ({
  __esModule: true,
  default: { info: jest.fn(), error: jest.fn(), warn: jest.fn() },
}));
type Mocked = Record<string, jest.Mock<(...args: any[]) => any>>;
const repo = campaignRepository as unknown as Mocked;
const audience = audienceResolver as unknown as Mocked;
const draft = { id: "c-1", tenant_id: "tenant-1", status: "draft", channels: ["email", "sms"], audience_filter: {} };

beforeEach(() => {
  {jest.clearAllMocks()};
  repo.findById.mockResolvedValue(draft);
  repo.listTemplates.mockResolvedValue([{ channel: "email" }, { channel: "sms" }]);
  audience.resolve.mockResolvedValue([{ id: "u-1" }, { id: "u-2" }]);
});

describe("campaignService.prepareSend", () => {
  it("refuses another tenant's campaign", async () => {
    await expect(campaignService.prepareSend("c-1", "tenant-2")).rejects.toMatchObject({ statusCode: 403 });
    expect(repo.snapshotRecipients).not.toHaveBeenCalled();
  });

  it("refuses to send when a channel has no template", async () => {
    repo.listTemplates.mockResolvedValue([{ channel: "email" }]);

    await expect(campaignService.prepareSend("c-1", "tenant-1")).rejects.toThrow("Missing templates for: sms");
  });

  it("snapshots one recipient row per user per channel", async () => {
    const result = await campaignService.prepareSend("c-1", "tenant-1");

    expect(result).toEqual({ audienceSize: 2, recipientRows: 4 });
    expect(repo.updateStatus).toHaveBeenCalledWith("c-1", "sending");
  });
});
