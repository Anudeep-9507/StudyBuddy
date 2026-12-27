"use client";

import { Button, Card, SettingRow } from "@/components/ui";
import { useViewer } from "@/components/shell/ViewerProvider";
import { openShare } from "@/lib/share/store";

/** Who is logged in, and passing StudyBuddy on. Logging out is under Advanced (AdvancedSettings.tsx). */
export function AccountSettings() {
  const viewer = useViewer();
  return (
    <>
      <Card title="Account" subtitle={viewer.email ? `Logged in as ${viewer.email}` : `Logged in as ${viewer.name}`} />
      <Card title="Share and keep">
        <div className="sl-setting-list">
          <SettingRow label="Tell a friend" hint="A short message with the link, ready to send." id="share-tell">
            <Button variant="soft" size="sm" icon="share" onClick={() => openShare({ kind: "tell" })}>
              See the message
            </Button>
          </SettingRow>
          <SettingRow label="Keep StudyBuddy close" hint="In your bookmarks, or on your home screen." id="share-keep">
            <Button variant="soft" size="sm" icon="bookmark" onClick={() => openShare({ kind: "keep" })}>
              Show me how
            </Button>
          </SettingRow>
        </div>
      </Card>
    </>
  );
}
