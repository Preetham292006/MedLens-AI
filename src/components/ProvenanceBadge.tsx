import React from "react";
import { ProvenanceTier } from "@/lib/types";
import { User, FileText, Sparkles, Calculator, ShieldCheck } from "lucide-react";

interface ProvenanceBadgeProps {
  tier: ProvenanceTier;
  onClick?: () => void;
  interactive?: boolean;
  size?: "sm" | "md";
}

export const ProvenanceBadge: React.FC<ProvenanceBadgeProps> = ({
  tier,
  onClick,
  interactive = true,
  size = "md",
}) => {
  const config = getProvenanceConfig(tier);
  const Icon = config.icon;
  const sizeClasses = size === "sm" ? "px-2.5 py-0.5 text-[10px]" : "px-3 py-1 text-xs";
  const iconSize = size === "sm" ? "w-3 h-3" : "w-3.5 h-3.5";

  const badgeContent = (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full font-semibold border transition-all ${sizeClasses} ${
        config.className
      } ${interactive ? "cursor-pointer hover:shadow-2xs hover:scale-102 active:scale-98" : ""}`}
    >
      <Icon className={iconSize} aria-hidden="true" />
      <span>{config.label}</span>
    </span>
  );

  if (interactive && onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={`View provenance details for origin: ${config.label}`}
        title={`Origin: ${config.label}. Click to inspect source audit details.`}
        className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#86DFF0] rounded-full"
      >
        {badgeContent}
      </button>
    );
  }

  return badgeContent;
};

function getProvenanceConfig(tier: ProvenanceTier) {
  switch (tier) {
    case "PATIENT_PROVIDED":
      return {
        label: "Patient Provided",
        icon: User,
        className: "bg-[#EDE9FE] text-[#4F46E5] border-[#DDD6FE] hover:bg-[#DDD6FE]/60",
      };
    case "REPORT_EXTRACTED":
      return {
        label: "Report Extracted",
        icon: FileText,
        className: "bg-[#DDF5F7] text-[#006C78] border-[#B8EBF1] hover:bg-[#86DFF0]/30",
      };
    case "AI_GENERATED":
      return {
        label: "AI Generated",
        icon: Sparkles,
        className: "bg-[#FFF4ED] text-[#D97706] border-[#F0CDBA] hover:bg-[#FFE8DE]",
      };
    case "DERIVED_FROM_SOURCE":
      return {
        label: "Derived from Source Data",
        icon: Calculator,
        className: "bg-[#F1EEEA] text-[#30302E] border-[#E7E2DC] hover:bg-[#EAE7E2]",
      };
    case "USER_VERIFIED":
      return {
        label: "Verified by User",
        icon: ShieldCheck,
        className: "bg-[#E6F7F2] text-[#059669] border-[#A7F3D0] hover:bg-[#D1F2E9]",
      };
    default:
      return {
        label: "Unknown Origin",
        icon: FileText,
        className: "bg-[#F1EEEA] text-[#777875] border-[#E7E2DC]",
      };
  }
}
