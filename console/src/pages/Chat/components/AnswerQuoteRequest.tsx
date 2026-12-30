import {
  cloneElement,
  isValidElement,
  type ReactElement,
  type ReactNode,
} from "react";
import { useTranslation } from "react-i18next";
import type { IAgentScopeRuntimeRequest } from "@agentscope-ai/chat";
import { FileText } from "lucide-react";
import {
  quotesFromMessage,
  withoutAnswerQuoteContent,
  type AnswerFileReferenceSource,
  type AnswerQuote,
} from "../answerQuotes";
import { compactFileReferenceLabel } from "../fileReferenceFormatting";
import {
  openQuoteSource,
  useWorkspaceQuotes,
} from "../../../features/files-workspace/workspaceQuotes";
import styles from "./AnswerQuoteComposer.module.less";
import {
  displayExpertRequest,
  parseAssignmentDetails,
} from "../readOrchestrationPrompt";
import { useMinimaxStyle } from "../../../utils/ugsciStylePreference";
import { useReferenceClick } from "../useReferenceClick";

function AssignmentDetails({ details }: { details: string }) {
  const { t } = useTranslation();
  const minimax = useMinimaxStyle();
  const items = minimax ? parseAssignmentDetails(details) : [];
  return (
    <details className={styles.sent} data-expert-assignment-details>
      <summary>{t("expertChat.assignmentDetails", "指派详情")}</summary>
      {items.length ? (
        <ol className={styles.assignmentList}>
          {items.map((item) => (
            <li key={`${item.order}-${item.agentId}`}>
              <span className={styles.assignmentName}>{item.name}</span>
              {item.duty && (
                <span className={styles.assignmentDuty}>{item.duty}</span>
              )}
            </li>
          ))}
        </ol>
      ) : (
        <div style={{ whiteSpace: "pre-wrap" }}>{details}</div>
      )}
    </details>
  );
}

export function FileReferenceButton({
  source,
}: {
  source: AnswerFileReferenceSource;
}) {
  const workspace = useWorkspaceQuotes();
  const path = source.target.path;
  const { activate, ...pointer } = useReferenceClick(path);
  return (
    <button
      type="button"
      className={styles.label}
      title={path}
      {...pointer}
      onClick={(event) =>
        activate(event, (trigger) =>
          openQuoteSource(source, workspace?.scope, trigger),
        )
      }
    >
      <FileText size={13} aria-hidden="true" />
      <span>{compactFileReferenceLabel({ kind: "file", path })}</span>
    </button>
  );
}

export function AnswerQuoteSummary({ quotes }: { quotes: AnswerQuote[] }) {
  const { t } = useTranslation();
  const workspace = useWorkspaceQuotes();
  if (!quotes.length) return null;
  const references = quotes.filter(
    (quote) => quote.source?.kind === "file-reference",
  );
  const passages = quotes.filter(
    (quote) => quote.source?.kind !== "file-reference",
  );
  return (
    <>
      {references.length > 0 && (
        <div className={styles.sentReferences} data-sent-file-references>
          {references.map(
            ({ id, source }) =>
              source?.kind === "file-reference" && (
                <span className={styles.chip} key={id}>
                  <FileReferenceButton source={source} />
                </span>
              ),
          )}
        </div>
      )}
      {passages.length > 0 && (
        <details className={styles.sent} data-sent-answer-quotes>
          <summary>
            {t("chat.answerQuote.count", { count: passages.length })}
          </summary>
          {passages.map((quote) => (
            <blockquote key={quote.id}>
              {quote.source && (
                <button
                  type="button"
                  onClick={() =>
                    openQuoteSource(quote.source!, workspace?.scope)
                  }
                >
                  {quote.messageId}
                </button>
              )}
              {quote.text}
            </blockquote>
          ))}
        </details>
      )}
    </>
  );
}

/** Keep the SDK's card, media, actions and public plugin slots mounted. */
export function renderQuotedRequest(
  data: IAgentScopeRuntimeRequest,
  fallback: ReactNode,
): ReactNode {
  const display = displayExpertRequest(data);
  const details = display.assignmentDetails;
  const quotes = (display.input || []).flatMap((message) =>
    quotesFromMessage(message as unknown as Record<string, unknown>),
  );
  if ((!details && !quotes.length) || !isValidElement(fallback))
    return fallback;
  const node = fallback as ReactElement<{
    data: IAgentScopeRuntimeRequest;
    contentPrepend?: ReactNode;
    contentAppend?: ReactNode;
  }>;
  if (!node.props.data)
    return (
      <>
        <AnswerQuoteSummary quotes={quotes} />
        {fallback}
        {details && <AssignmentDetails details={details} />}
      </>
    );
  return cloneElement(node, {
    data: quotes.length
      ? ({
          ...display,
          input: display.input.map((message) =>
            withoutAnswerQuoteContent(
              message as unknown as Record<string, unknown>,
            ),
          ),
        } as IAgentScopeRuntimeRequest)
      : display,
    contentAppend: details ? (
      <>
        <AssignmentDetails details={details} />
        {node.props.contentAppend}
      </>
    ) : (
      node.props.contentAppend
    ),
    contentPrepend: (
      <>
        {node.props.contentPrepend}
        <AnswerQuoteSummary quotes={quotes} />
      </>
    ),
  });
}
