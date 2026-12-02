import type { ReactNode } from "react";
import "./block.css";

/** Một block nội dung có tiêu đề + 1 dòng mô tả (vòng 11: Tổng quan, Khách hàng, Nhà cung cấp). */
export function Block({
  id,
  title,
  desc,
  action,
  className,
  children,
}: {
  id: string;
  title: ReactNode;
  desc?: ReactNode;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      className={"blk" + (className ? " " + className : "")}
      aria-labelledby={id + "-title"}
      id={id}
    >
      <header className="blk-head">
        <div>
          <h2 id={id + "-title"}>{title}</h2>
          {desc && <p>{desc}</p>}
        </div>
        {action && <div className="blk-action">{action}</div>}
      </header>
      {children}
    </section>
  );
}
