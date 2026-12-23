import { Badge } from "@patria/platform-kit/parts/badge";
import { Page } from "@patria/platform-kit/parts/page";
import { PageHeader } from "@patria/platform-kit/parts/page-header";
import { StateMessage } from "@patria/platform-kit/parts/state-message";
import { listTopics } from "@/server/topics";

// Read on every visit, so a change by an admin shows at once.
export const dynamic = "force-dynamic";

export default async function CatalogPage() {
  const topics = await listTopics();
  return (
    <Page name="catalog">
      <PageHeader
        title="Catalog"
        description="Free courses, written by members of Patria Developer. Reading needs no account."
        meta={topics.map((topic) => (
          <Badge key={topic.id}>{topic.name}</Badge>
        ))}
      />
      <StateMessage kind="empty" title="No courses yet" description="The first ones will show up here." />
    </Page>
  );
}
