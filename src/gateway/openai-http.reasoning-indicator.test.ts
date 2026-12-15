import type { ServerResponse } from "node:http";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { emitAgentEvent } from "../infra/agent-events.js";
import { startReasoningIndicator } from "./openai-http.js";

const identity = { runId: "run-reasoning-indicator", model: "openclaw", created: 1 };

function createFakeResponse() {
  const frames: string[] = [];
  const res = {
    writableEnded: false,
    destroyed: false,
    write: (chunk: string) => {
      frames.push(chunk);
      return true;
    },
  } as unknown as ServerResponse;
  const reasoning = () =>
    frames
      .map((frame) => frame.replace(/^data: /, "").trim())
      .filter((frame) => frame.startsWith("{"))
      .map((frame) => JSON.parse(frame).choices[0].delta.reasoning_content)
      .filter((value): value is string => typeof value === "string");
  return { res, reasoning };
}

describe("startReasoningIndicator", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("writes a placeholder once, then a dot per heartbeat while thinking", () => {
    const { res, reasoning } = createFakeResponse();
    const stop = startReasoningIndicator({
      res,
      identity,
      runId: identity.runId,
      signal: new AbortController().signal,
    });
    emitAgentEvent({ runId: identity.runId, stream: "thinking", data: { text: "secret" } });
    emitAgentEvent({ runId: identity.runId, stream: "thinking", data: { text: "more" } });
    expect(reasoning()).toEqual(["Thinking…"]);
    vi.advanceTimersByTime(60_000);
    expect(reasoning()).toEqual(["Thinking…", ".", "."]);
    stop();
  });

  it("labels tool start and stops heartbeat once assistant text arrives", () => {
    const { res, reasoning } = createFakeResponse();
    const stop = startReasoningIndicator({
      res,
      identity,
      runId: identity.runId,
      signal: new AbortController().signal,
    });
    emitAgentEvent({
      runId: identity.runId,
      stream: "item",
      data: { phase: "start", title: "bash" },
    });
    expect(reasoning()).toEqual(["Running: bash"]);
    emitAgentEvent({
      runId: identity.runId,
      stream: "assistant",
      data: { text: "hi", delta: "hi" },
    });
    vi.advanceTimersByTime(90_000);
    expect(reasoning()).toEqual(["Running: bash"]);
    stop();
  });

  it("clears the timer on dispose and on abort", () => {
    const { res, reasoning } = createFakeResponse();
    const controller = new AbortController();
    startReasoningIndicator({ res, identity, runId: identity.runId, signal: controller.signal });
    emitAgentEvent({ runId: identity.runId, stream: "thinking", data: {} });
    controller.abort();
    vi.advanceTimersByTime(90_000);
    expect(reasoning()).toEqual(["Thinking…"]);
    expect(vi.getTimerCount()).toBe(0);
  });
});
