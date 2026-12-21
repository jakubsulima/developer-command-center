import { useNavigate } from "react-router-dom";
import { useStore } from "../app/useStore";
import type { InboxItem } from "../domain/types";
import { t } from "../i18n/language";
import { useActionFeedback } from "./action-feedback-context";

export function captureAddress(item: InboxItem) {
  return `/inbox?status=${item.status}&item=${item.id}`;
}

export function useCaptureFeedback() {
  const { undoCapture } = useStore();
  const { notifyUndo } = useActionFeedback();
  const navigate = useNavigate();
  return (item: InboxItem) => notifyUndo({
    event: "saved",
    message: t("Zapisano w Skrzynce."),
    undo: () => undoCapture(item.id),
    action: { label: t("Otwórz"), onClick: () => navigate(captureAddress(item)) }
  });
}
