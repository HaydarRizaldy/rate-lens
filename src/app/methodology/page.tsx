import type { Metadata } from "next";
import { Methodology } from "@/components/Methodology";

export const metadata: Metadata = {
  title: "How RateLens works · RateLens",
  description: "How RateLens estimates reach, prices a quote, rates it through three lenses, and checks its own calibration. Every default and limitation.",
};

export default function Page() {
  return <Methodology />;
}
