-- Bolo & Build × syntax2code: partner source tag on registrations + Kurnool venue.
-- Run once against the production database BEFORE deploying the code. Safe to re-run.
begin;

-- 1. Where a registration came from: null = RepoRally directly, 'syntax2code' = the partner link.
alter table "HackathonParticipant" add column if not exists "source" text;
create index if not exists "HackathonParticipant_hackathonId_source_idx"
  on "HackathonParticipant"("hackathonId", "source");

-- 2. Keep the DB copy of the event in step with lib/curated-events.ts (the page itself reads the code).
update "Hackathon"
set "prizePool" = 'CareConnect opportunity, AI plans and a cash prize for the best build log',
    "faqs" = replace(
               replace("faqs"::text,
                 'in Hyderabad, India and online. You can join in person or from anywhere.',
                 'in person at G. Pullaiah College of Engineering and Technology (GPCET), Kurnool, Andhra Pradesh, and online from anywhere.'),
               'Offline seats in Hyderabad are limited, so register early.',
               'Offline seats in Kurnool are limited to 100 shortlisted students. Everyone else joins online.')::jsonb,
    "updatedAt" = now()
where "slug" = 'bolo-and-build';

-- 3. The announcement article still names the old venue.
update "Article"
set "content" = replace("content"::text,
      'in person in Hyderabad and online for everyone else',
      'in person at G. Pullaiah College of Engineering and Technology, Kurnool, for 100 shortlisted students, and online for everyone else')::jsonb,
    "updatedAt" = now()
where "slug" = 'introducing-bolo-and-build-voice-hackathon';

commit;

-- Handy queries (read-only):
--
-- Everyone registered so far, for the venue / online-or-offline Google Form mail:
--   select p."name", p."email", coalesce(p."source", 'reporally') as source, p."createdAt"
--   from "HackathonParticipant" p join "Hackathon" h on h."id" = p."hackathonId"
--   where h."slug" = 'bolo-and-build' order by p."createdAt";
--
-- Count by source:
--   select coalesce(p."source", 'reporally') as source, count(*)
--   from "HackathonParticipant" p join "Hackathon" h on h."id" = p."hackathonId"
--   where h."slug" = 'bolo-and-build' group by 1;
