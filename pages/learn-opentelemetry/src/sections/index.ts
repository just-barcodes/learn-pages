import type { ComponentType } from "react";
import { SECTION_IDS, type SectionId } from "../route";
import { Before } from "./Before";
import { Collector } from "./Collector";
import { Context } from "./Context";
import { Missing } from "./Missing";
import { Otlp } from "./Otlp";
import { Pitfalls } from "./Pitfalls";
import { RequestSection } from "./Request";
import { Sampling } from "./Sampling";
import { Sdk } from "./Sdk";
import { Signals } from "./Signals";

export interface Section {
  id: SectionId;
  title: string;
  Body: ComponentType;
}

const BODIES: Record<SectionId, Omit<Section, "id">> = {
  request: { title: "One request, three services", Body: RequestSection },
  before: { title: "Before OpenTelemetry, and what it changed", Body: Before },
  sdk: { title: "API and SDK: what starting a span does", Body: Sdk },
  context: { title: "Context: how the trace crosses boundaries", Body: Context },
  otlp: { title: "What goes over the wire: OTLP", Body: Otlp },
  sampling: { title: "Sampling", Body: Sampling },
  collector: { title: "The Collector", Body: Collector },
  signals: { title: "Metrics and logs, briefly", Body: Signals },
  missing: { title: "When telemetry goes missing", Body: Missing },
  pitfalls: { title: "Pitfalls", Body: Pitfalls },
};

/** In reading order, as SECTION_IDS lists them. */
export const SECTIONS: Section[] = SECTION_IDS.map((id) => ({ id, ...BODIES[id] }));
