import { describe, expect, it } from "vitest";
import { parseAssignmentDetails } from "./readOrchestrationPrompt";

describe("parseAssignmentDetails", () => {
  it("reads the generated assignment block into ordered roles", () => {
    const details = [
      "1. @测井分析师（agent_id: log_analyst）",
      "   分工：检查日期、单位和停产段",
      "2. @油藏工程师（agent_id: reservoir_eng）",
      "   分工：完成递减拟合与预测边界",
      "   并给出残差",
    ].join("\n");
    expect(parseAssignmentDetails(details)).toEqual([
      {
        order: 1,
        name: "测井分析师",
        agentId: "log_analyst",
        duty: "检查日期、单位和停产段",
      },
      {
        order: 2,
        name: "油藏工程师",
        agentId: "reservoir_eng",
        duty: "完成递减拟合与预测边界\n并给出残差",
      },
    ]);
  });

  it("keeps an assignment without a duty line", () => {
    expect(parseAssignmentDetails("1. @qa（agent_id: qa）")).toEqual([
      { order: 1, name: "qa", agentId: "qa", duty: undefined },
    ]);
  });

  it("returns nothing for ordinary user text", () => {
    expect(parseAssignmentDetails("请评审这份报告")).toEqual([]);
    expect(parseAssignmentDetails("")).toEqual([]);
  });
});
