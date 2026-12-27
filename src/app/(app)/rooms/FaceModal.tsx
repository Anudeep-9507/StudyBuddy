"use client";

import { useEffect, useState } from "react";
import { DemoDot } from "@/components/rooms/DemoDot";
import { StatusSign } from "@/components/rooms/StatusSign";
import { Avatar, Button, Dialog, Icon, Modal } from "@/components/ui";
import { matesApi, privacyApi } from "@/lib/rooms/api";
import { isDemo } from "@/lib/rooms/demo-id";
import { whatTheyDo } from "@/lib/rooms/lively";
import { readRequests } from "@/lib/rooms/reads";
import { SEAT_RING } from "@/lib/rooms/seats";
import type { FriendRequest, RoomFace } from "@/lib/rooms/types";
import { createClient } from "@/lib/supabase/client";

/** Someone at a tile who isn't in your room: what they show. Cheers and studying side by side need the same room (see PersonModal). */
export function FaceModal({
  face: f,
  here,
  mate,
  viewerId,
  now,
  busy,
  onRun,
  onPrivacy,
  onClose,
}: {
  face: RoomFace;
  /** The common room's name, for whoever sits in it. */
  here: string;
  mate: boolean;
  viewerId: string;
  now: number | null;
  busy: boolean;
  onRun: (change: () => Promise<unknown>, done?: string) => Promise<boolean>;
  onPrivacy: () => void;
  onClose: () => void;
}) {
  const [asking, setAsking] = useState(false);
  const you = f.id === viewerId;
  // Someone who keeps their name to themselves isn't asked to be friends.
  const canAsk = !you && !isDemo(f.id) && !mate && f.room !== null && f.name !== "Someone";
  /** The request between the two of you. Undefined until it is read, null when there is none. */
  const [request, setRequest] = useState<Pick<FriendRequest, "id" | "incoming"> | null | undefined>();
  const [asked, setAsked] = useState(false);
  useEffect(() => {
    if (!canAsk) return;
    let live = true;
    readRequests(createClient(), viewerId).then(
      (all) => live && setRequest(all.find((r) => r.person.id === f.id) ?? null),
      // The database still refuses a second request.
      () => live && setRequest(null),
    );
    return () => {
      live = false;
    };
  }, [canAsk, viewerId, f.id]);
  const { status, text } = whatTheyDo(f, now);
  // The room is left out for whoever doesn't see their name.
  const room = f.room === undefined ? here : (f.room ?? "another room");
  return (
    <>
      <Modal open title={you ? "Your desk" : f.name} size="sm" onClose={onClose}>
        <div className="rm-form">
          <div className="rm-person">
            <span className="rm-seat">
              <Avatar name={f.name} src={f.avatarUrl ?? undefined} size="lg" presence={status ? SEAT_RING[status] : undefined} />
              <StatusSign status={status} />
            </span>
            <div className="st-min0">
              {text && (
                <p className="rm-person-status">
                  <DemoDot id={f.id} />
                  {text}
                </p>
              )}
              <p className="rm-inv-line">In {room}</p>
              {mate && <p className="rm-inv-line">Your study mate</p>}
            </div>
          </div>
          {you ? (
            <button type="button" className="rm-quiet-link" onClick={onPrivacy}>
              <Icon name="eye" size={14} /> Choose what others see
            </button>
          ) : (
            <>
              <p className="sb-hint">Sit in the same room to cheer them or study side by side.</p>
              {canAsk && (
                <div className="rm-form-actions sb-sheet-actions">
                  {request?.incoming ? (
                    <Button variant="soft" className="sb-sheet-main" disabled={busy} onClick={() => void onRun(() => matesApi.accept(request.id), `You and ${f.name} are study mates.`)}>
                      Accept friend request
                    </Button>
                  ) : asked || request ? (
                    <Button variant="ghost" className="sb-sheet-main" disabled>
                      Friend request sent
                    </Button>
                  ) : (
                    <Button
                      variant="soft"
                      className="sb-sheet-main"
                      disabled={busy || request === undefined}
                      onClick={() => void onRun(() => matesApi.ask(f), `Friend request sent to ${f.name}.`).then((sent) => sent && setAsked(true))}
                    >
                      Add friend
                    </Button>
                  )}
                </div>
              )}
              {!isDemo(f.id) && (
                <div className="rm-person-more">
                  <button type="button" className="rm-quiet-link is-danger" onClick={() => setAsking(true)}>
                    Block
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </Modal>
      <Dialog
        open={asking}
        title={`Block ${f.name}?`}
        body={`You won\u2019t see each other in rooms, and neither of you can cheer, pair up or send requests.${mate ? " You\u2019ll also stop being study mates." : ""} They aren\u2019t told. You can undo it in Settings.`}
        cancelLabel="Cancel"
        confirmLabel="Block"
        tone="danger"
        onCancel={() => setAsking(false)}
        onConfirm={() => {
          onClose();
          void onRun(() => privacyApi.block(f.id), `${f.name} is blocked.`);
        }}
      />
    </>
  );
}
