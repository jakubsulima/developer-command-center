import { act, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ActionStatusHoldHint } from "./ActionStatusControls";

let userId = "first";
vi.mock("../auth/useAuth", () => ({ useAuth: () => ({ user: { id: userId } }) }));

afterEach(() => {
  userId = "first";
  vi.useRealTimers();
  localStorage.removeItem("command-status-discovered:first");
  localStorage.removeItem("command-status-discovered:second");
});

it("pokazuje wskazówkę o przytrzymaniu tylko raz przez 10 sekund", () => {
  vi.useFakeTimers();
  const view = render(<ActionStatusHoldHint />);
  const hint = /Przytrzymaj|przytrzymaniem/;
  expect(screen.getByText(hint)).toBeVisible();
  act(() => { vi.advanceTimersByTime(10_000); });
  expect(screen.queryByText(hint)).toBeNull();

  view.unmount();
  render(<ActionStatusHoldHint />);
  expect(screen.queryByText(hint)).toBeNull();
});

it("zapamiętuje wskazówkę osobno dla każdego konta", () => {
  const view = render(<ActionStatusHoldHint />);
  userId = "second";
  view.rerender(<ActionStatusHoldHint />);
  expect(screen.getByText(/Przytrzymaj|przytrzymaniem/)).toBeVisible();
  userId = "first";
  view.rerender(<ActionStatusHoldHint />);
  expect(screen.queryByText(/Przytrzymaj|przytrzymaniem/)).toBeNull();
});
