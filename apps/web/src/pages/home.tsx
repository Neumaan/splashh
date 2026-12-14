import { site } from "@saas/config/site";
import { PageHeader } from "@saas/ui";

import { useSession } from "../components/app-shell";
import { useWebTranslator } from "../lib/i18n";

/**
 * Authenticated home. M0 presents the real account context; page tools and
 * activity arrive only with their owning feature contracts (D216).
 */
export function HomePage() {
  const session = useSession();
  const translator = useWebTranslator();

  return (
    <PageHeader
      title={translator.format("home.title", { productName: site.name })}
      subtitle={translator.format("home.greeting", { email: session.email })}
    />
  );
}
