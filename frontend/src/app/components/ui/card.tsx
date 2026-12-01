import * as React from "react";
import { cn } from "./utils";

// กล่องเนื้อหาพื้นขาว ขอบบาง ไม่มีเงา (ธีมขาว-น้ำเงิน มินิมอล)
const Card = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div
      ref={ref}
      className={cn("rounded-lg border border-[#E5E7EB] bg-white", className)}
      {...props}
    />
  )
);
Card.displayName = "Card";

// หัวกล่อง: ชื่อด้านซ้าย + ปุ่ม/ช่องค้นหาด้านขวา
function CardHeader({
  title,
  icon,
  actions,
  className,
}: {
  title: React.ReactNode;
  icon?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] px-4 py-3",
        className
      )}
    >
      <h2 className="flex items-center gap-2 text-sm font-semibold">
        {icon && <span className="text-[#0066B3]">{icon}</span>}
        {title}
      </h2>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

const CardContent = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => <div ref={ref} className={cn("p-4", className)} {...props} />
);
CardContent.displayName = "CardContent";

export { Card, CardHeader, CardContent };
