import { Info, ListChecks, ShieldCheck } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { PageSection } from "@/components/shared/page-section";
import { Card } from "@/components/ui/card";
import { DemoEnvironments } from "@/features/demos/components/demo-environments";
import { getActiveDemoEnvironments } from "@/features/demos/demo.service";

const demoFeatures = [
  "Student information and enrollment workflows",
  "Teacher, parent, and student portal experiences",
  "Attendance, communication, and academic administration",
  "School website and day-to-day operations",
];

export default async function PartnerDemoResourcePage() {
  const environments = await getActiveDemoEnvironments();
  return (
    <>
      <PageHeader
        title="Product demonstration"
        description="A simple guide for showing school teams how ArclivoLabs School ERP can support their daily work."
      />
      <div className="space-y-8">
        <PageSection
          title="Approved demo environments"
          description="Open only the demonstration environments configured and approved by your administrator."
        >
          <DemoEnvironments environments={environments} />
        </PageSection>

        <PageSection
          title="A simple presentation guide"
          description="Keep the conversation focused on the school's needs."
        >
          <Card className="p-4 sm:p-5">
            <ol className="space-y-4">
              {[
                [
                  "Start with their workflow",
                  "Ask how the school currently handles admissions, attendance, communication, and reporting.",
                ],
                [
                  "Show only relevant areas",
                  "Choose the portal that matches the role and needs of the people in the meeting.",
                ],
                [
                  "Use approved sample data",
                  "Never enter or display real student, parent, or teacher information in a demo.",
                ],
                [
                  "Agree on a next step",
                  "Record their questions, schedule a follow-up, and capture a demo outcome on the lead.",
                ],
              ].map(([title, description], index) => (
                <li key={title} className="flex gap-3">
                  <span className="bg-primary/10 text-primary flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-semibold">
                    {index + 1}
                  </span>
                  <div>
                    <p className="text-sm font-semibold">{title}</p>
                    <p className="text-secondary mt-1 text-sm leading-5">
                      {description}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </Card>
        </PageSection>

        <PageSection
          title="Product areas to introduce"
          description="Tailor the walkthrough to the school's priorities."
        >
          <div className="grid gap-3 sm:grid-cols-2">
            {demoFeatures.map((feature) => (
              <Card key={feature} className="flex items-start gap-3 p-4">
                <ListChecks
                  className="text-primary mt-0.5 size-5 shrink-0"
                  aria-hidden="true"
                />
                <p className="text-sm leading-6">{feature}</p>
              </Card>
            ))}
          </div>
        </PageSection>

        <PageSection title="Demo safety">
          <Card className="flex items-start gap-3 p-4 sm:p-5">
            <ShieldCheck
              className="text-success mt-0.5 size-5 shrink-0"
              aria-hidden="true"
            />
            <p className="text-secondary text-sm leading-6">
              Use only the approved links above. The portal does not verify
              third-party demo isolation or create school accounts. If no demo
              environment is listed, contact an administrator rather than
              sharing a production URL or credentials.
            </p>
          </Card>
        </PageSection>

        <PageSection title="Frequently asked questions">
          <div className="space-y-3">
            {[
              [
                "Can I use a real school's student records?",
                "No. Demonstrations must use approved synthetic data only. Do not copy real school information into a demo environment.",
              ],
              [
                "Does opening a demo create a school account?",
                "No. This portal only opens the configured external demo link. It does not create a tenant or account.",
              ],
              [
                "What if the demo is unavailable?",
                "Do not replace it with an unapproved or production link. Ask an administrator to verify the configured demo environment.",
              ],
            ].map(([question, answer]) => (
              <details
                key={question}
                className="border-border bg-card rounded-xl border p-4"
              >
                <summary className="flex min-h-8 cursor-pointer items-center gap-2 font-medium">
                  <Info
                    className="text-secondary size-4 shrink-0"
                    aria-hidden="true"
                  />
                  {question}
                </summary>
                <p className="text-secondary mt-2 pl-6 text-sm leading-6">
                  {answer}
                </p>
              </details>
            ))}
          </div>
        </PageSection>
      </div>
    </>
  );
}
