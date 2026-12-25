# N13. More courses

- **New:** the site can find up to four other published courses for a course: first of its topic, the newest first, then the newest of other topics. No page shows them yet.
- **For builders:** call `moreCourses(courseId)` from `server/courses.ts`, on the course page and after the last lesson. It gives `{ courses, topic: { id, name, hidden }, inTopic }`, or `undefined` when the course isn't published. `courses` are catalog cards. `inTopic` counts every published course of the topic, this one too, for "All 13 in Other". Don't link to a topic that is `hidden`: the catalog has no page for it. When no card has `topic.id`, head the list with something else than the topic's name.
