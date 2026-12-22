"use client";

import type { ReactNode } from "react";
import { cx } from "@/lib/cx";
import { CoverageMeter, type CoverageMeterProps } from "./CoverageMeter";
import { Icon } from "./Icon";

export type TopicStatus = "not-started" | "studied" | "revised" | "due";

const TOPIC_WORD: Record<TopicStatus, string> = {
  "not-started": "Not started",
  studied: "Studied",
  revised: "Revised",
  due: "Revision due",
};

/** A row in the syllabus tree. Pass child SubjectItems as children with `expanded` set. */
export interface SubjectItemProps {
  name: string;
  meta?: string;
  level?: "subject" | "chapter" | "topic" | "subtopic";
  coverage?: CoverageMeterProps;
  status?: TopicStatus;
  /** Set (true or false) to make the row a disclosure. */
  expanded?: boolean;
  selected?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  children?: ReactNode;
  className?: string;
}

export function SubjectItem({
  name,
  meta,
  level = "subject",
  coverage,
  status,
  expanded,
  selected,
  disabled,
  onClick,
  children,
  className,
}: SubjectItemProps) {
  const expandable = expanded !== undefined;
  const inner = (
    <>
      {expandable && (
        <span className="sb-subject-chevron">
          <Icon name={expanded ? "down" : "chevron"} size={16} />
        </span>
      )}
      <span className="sb-subject-text">
        <span className="sb-subject-name">{name}</span>
        {meta && <span className="sb-subject-meta">{meta}</span>}
      </span>
      {coverage && <CoverageMeter {...coverage} className="sb-subject-coverage" />}
      {status && (
        <span className={`sb-topic-status sb-topic-${status}`}>
          <span className="sb-topic-dot" aria-hidden="true" />
          {TOPIC_WORD[status]}
        </span>
      )}
    </>
  );
  const cls = cx("sb-subject", `sb-subject-${level}`, selected && "is-selected", disabled && "is-disabled", className);

  return (
    <div className="sb-subject-wrap">
      {onClick ? (
        <button
          type="button"
          className={cls}
          onClick={onClick}
          disabled={disabled}
          aria-expanded={expandable ? !!expanded : undefined}
          aria-current={selected ? "true" : undefined}
        >
          {inner}
        </button>
      ) : (
        <div className={cls}>{inner}</div>
      )}
      {expandable && expanded && children && <div className="sb-subject-children">{children}</div>}
    </div>
  );
}
