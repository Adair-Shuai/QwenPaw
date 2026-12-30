import React, { useLayoutEffect, useRef } from "react";
import { ChevronLeft } from "lucide-react";
import type { Mission, MissionFormat } from "../../api/modules/missions";
import type { UnoAgent } from "../../api/modules/uno";
import { MissionPlanner } from "./MissionPlanner";
import { MissionRun } from "./MissionRun";
import { useUnoLanguage } from "./text";
import styles from "./index.module.less";
import css from "./mission.module.less";

export interface MissionProps {
  scopedAgent?: string;
  dispatchEnabled?: boolean;
  projectId?: string;
  id?: string;
  goal: string;
  agents: UnoAgent[];
  template?: Mission;
  current: () => boolean;
  invalidate: (error: unknown) => boolean;
  acceptRevision: (revision: string) => boolean;
  select: (id: string) => void;
  back: () => void;
  download: (job: Mission, format: MissionFormat) => Promise<void>;
  renderExtras?: (job: Mission) => React.ReactNode;
}

export function MissionDesk(props: MissionProps) {
  const { id, template, back } = props;
  const { say } = useUnoLanguage();
  const title = useRef<HTMLHeadingElement>(null);
  const stream = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (stream.current) stream.current.scrollTop = 0;
    title.current?.focus({ preventScroll: true });
  }, [id, template?.id]);
  // A navigation can race with the host's account-change notification.
  // Never mount the previous owner's template into that window.
  if (!props.current()) return null;
  const heading = id
    ? say("任务详情", "Mission details")
    : say("任务计划", "Mission plan");
  return (
    <div ref={stream} className={styles.stream}>
      <section className={styles.measure + " " + css.desk} aria-label={heading}>
        <button type="button" className={css.back} onClick={back}>
          <ChevronLeft size={15} aria-hidden />
          {id
            ? say("返回对话跟进", "Follow in chat")
            : say("返回对话", "Return to chat")}
        </button>
        <h2 ref={title} tabIndex={-1}>
          {heading}
        </h2>
        {id ? (
          <MissionRun key={id} {...props} id={id} />
        ) : (
          <MissionPlanner key={template?.id} {...props} />
        )}
      </section>
    </div>
  );
}
