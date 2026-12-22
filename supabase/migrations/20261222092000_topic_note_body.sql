-- StudyBuddy: a topic's note gets a description.
--
-- topics.note stays the note's title (at most 140 characters), shown in the Revision table. note_body is the
-- longer description, written on the topic's notes page. Both are empty until the student writes a note.

alter table public.topics
  add column note_body text check (char_length(note_body) <= 10000);

comment on column public.topics.note_body is
  'Description of the topic''s note, under its title in topics.note.';
