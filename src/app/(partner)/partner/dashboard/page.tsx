import {
  Activity,
  Building2,
  CalendarDays,
  CheckCircle2,
  Lightbulb,
} from "lucide-react";
import { PageSection } from "@/components/shared/page-section";
import { Announcements } from "@/features/dashboard/components/announcements";
import { DashboardStatCard } from "@/features/dashboard/components/dashboard-stat-card";
import { EarningsOverviewCard } from "@/features/dashboard/components/earnings-overview";
import { MonthlyTarget } from "@/features/dashboard/components/monthly-target";
import { ModuleUnavailable } from "@/features/dashboard/components/module-unavailable";
import { PartnerOnboardingGuide } from "@/features/dashboard/components/partner-onboarding-guide";
import { QuickActions } from "@/features/dashboard/components/quick-actions";
import { RecentActivity } from "@/features/dashboard/components/recent-activity";
import { SalesPerformance } from "@/features/dashboard/components/sales-performance";
import { SalesPipeline } from "@/features/dashboard/components/sales-pipeline";
import { SalesActivitySnapshot } from "@/features/dashboard/components/sales-activity-snapshot";
import { TodayTasks } from "@/features/dashboard/components/today-tasks";
import { WelcomeHeader } from "@/features/dashboard/components/welcome-header";
import { getPartnerDashboardData } from "@/features/dashboard/services/dashboard.service";

export default async function PartnerDashboardPage() {
  const dashboard = await getPartnerDashboardData();

  if (dashboard.partner.status !== "available") {
    return (
      <ModuleUnavailable
        title="Your dashboard is unavailable"
        message="We couldn't load your account details. Please try again."
        icon={Activity}
      />
    );
  }

  const partner = dashboard.partner.data;

  return (
    <div className="space-y-6">
      <WelcomeHeader partner={partner} />
      <PartnerOnboardingGuide partner={partner} />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.6fr)]">
        <PageSection title="Earnings" description="Your commission summary">
          <EarningsOverviewCard module={dashboard.earnings} />
        </PageSection>
        <PageSection
          title="Your numbers"
          description="A quick look at your school sales activity"
        >
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <DashboardStatCard
              label="Total leads"
              module={dashboard.statistics.totalLeads}
              icon={Building2}
              href="/partner/leads"
            />
            <DashboardStatCard
              label="Interested schools"
              module={dashboard.statistics.interestedSchools}
              icon={Lightbulb}
            />
            <DashboardStatCard
              label="Today's follow-ups"
              module={dashboard.statistics.todaysFollowUps}
              icon={CalendarDays}
            />
            <DashboardStatCard
              label="Closed deals"
              module={dashboard.statistics.closedDeals}
              icon={CheckCircle2}
              href="/partner/leads/clients"
            />
          </div>
        </PageSection>
      </div>

      <PageSection
        title="Calls and follow-ups"
        description="A clear count of your reported sales activity"
      >
        <SalesActivitySnapshot module={dashboard.salesActivity} />
      </PageSection>

      <div className="grid gap-6 xl:grid-cols-2">
        <PageSection
          title="Quick actions"
          description="Get to the tools you use most"
        >
          <QuickActions />
        </PageSection>
        <PageSection
          title="Today's tasks"
          description="Calls and reminders that need your attention"
        >
          <TodayTasks
            module={dashboard.tasks}
            timeZone={partner.businessTimezone}
          />
        </PageSection>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <PageSection
          title="Sales pipeline"
          description="Schools by their current sales stage"
        >
          <SalesPipeline module={dashboard.pipeline} />
        </PageSection>
        <PageSection
          title="Sales performance"
          description="Leads, interested schools, and verified conversions"
        >
          <SalesPerformance module={dashboard.performance} />
        </PageSection>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <PageSection
          title="Monthly target"
          description="Targets are optional and set by your administrator"
        >
          <MonthlyTarget module={dashboard.targets} />
        </PageSection>
        <PageSection
          title="Recent activity"
          description="Your latest school sales activity"
        >
          <RecentActivity
            module={dashboard.recentActivity}
            timeZone={partner.businessTimezone}
          />
        </PageSection>
      </div>

      <Announcements module={dashboard.announcements} />
    </div>
  );
}
