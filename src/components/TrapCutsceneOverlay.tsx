import React from 'react';
import { X } from 'lucide-react';
import { AVATAR_OPTIONS, ROOM_METADATA } from '../game/boardData';
import { PlayerState, RoomId } from '../game/types';

export interface TrapCutsceneData {
  room: RoomId;
  victims: PlayerState[];
  durationMs: number;
}

interface TrapCutsceneOverlayProps {
  cutscene: TrapCutsceneData | null;
  onDismiss: () => void;
}

const TRAP_STORY: Record<
  RoomId,
  {
    headline: string;
    trapEmoji: string;
    actionClass: string;
    caption: (names: string) => string;
  }
> = {
  hall: {
    headline: 'CLANG! AXE LAUNCH!',
    trapEmoji: '🪓',
    actionClass: 'cutscene-axe',
    caption: (names) => `The giant Falling Axe sent ${names} flying off the bridge!`,
  },
  library: {
    headline: 'CRASH! SECRET BOOKCASE!',
    trapEmoji: '📚',
    actionClass: 'cutscene-bookcase',
    caption: (names) => `The Secret Bookcase burst open and tumbled ${names} backward!`,
  },
  gallery: {
    headline: 'BOO! HAUNTED PORTRAIT!',
    trapEmoji: '🖼️',
    actionClass: 'cutscene-portrait',
    caption: (names) => `The Haunted Portrait jumped out and scared ${names} silly!`,
  },
  stairs: {
    headline: 'STRIKE! STAIRCASE BOWLING!',
    trapEmoji: '💀',
    actionClass: 'cutscene-stairs',
    caption: (names) => `The Glowing Skull bowled ${names} right down the Grand Staircase!`,
  },
};

export const TrapCutsceneOverlay: React.FC<TrapCutsceneOverlayProps> = ({
  cutscene,
  onDismiss,
}) => {
  if (!cutscene || cutscene.victims.length === 0) return null;

  const story = TRAP_STORY[cutscene.room];
  const roomInfo = ROOM_METADATA[cutscene.room];
  const names = cutscene.victims.map((v) => v.name).join(' & ');

  const getAvatarEmoji = (avatar: string) =>
    AVATAR_OPTIONS.find((a) => a.id === avatar)?.emoji ?? '🔦';

  return (
    <div className="center-overlay-layer" role="dialog" aria-live="assertive">
      <div className={`cutscene-card ${story.actionClass}`} style={{ borderColor: roomInfo.color }}>
        <button
          type="button"
          className="callout-close-btn"
          onClick={onDismiss}
          aria-label="Close trap cutscene"
        >
          <X size={18} />
        </button>

        <div className="cutscene-room-tag" style={{ color: roomInfo.color }}>
          {roomInfo.emoji} {roomInfo.name.toUpperCase()}
        </div>
        <h3 className="cutscene-headline">{story.headline}</h3>

        {/* Animated Cartoon Stage: Trap strikes & shocked/sad explorer flies away! */}
        <div className="cutscene-stage">
          <div className="cutscene-trap-actor">{story.trapEmoji}</div>
          <div className="cutscene-impact-burst">💥</div>
          <div className="cutscene-victims-row">
            {cutscene.victims.map((victim) => (
              <div
                key={victim.id}
                className="cutscene-victim-actor"
                style={{ borderColor: victim.color }}
              >
                <span className="victim-avatar-mini">{getAvatarEmoji(victim.avatar)}</span>
                <span className="victim-sad-face">😱</span>
                <span className="victim-cry-tear">😢</span>
                <span className="victim-name-tag" style={{ backgroundColor: victim.color }}>
                  {victim.name}
                </span>
              </div>
            ))}
          </div>
        </div>

        <p className="cutscene-caption">{story.caption(names)}</p>

        <button type="button" className="callout-continue-btn" onClick={onDismiss}>
          Ouch! Back to Safety
        </button>

        <div className="callout-timer-track">
          <div
            className="callout-timer-bar"
            style={{ animationDuration: `${cutscene.durationMs}ms` }}
          />
        </div>
      </div>
    </div>
  );
};
