# N16. A caption under a lesson's picture

- **New:** a picture in a lesson can have a caption, one line under it for every reader. The editor asks for it below the words for people who can't see the picture, and it can be left empty.
- **Changed:** the button on a chosen picture is "Description and caption" now.
- **Changed:** in the dialog for a picture that is already there, the button says "Change description and caption".
- **Database:** nothing changes. The caption is one more value of an image block in a lesson's JSON, and a stored lesson without it stays as it is. The previous version shows such a lesson without the caption, and drops the caption when the lesson is saved there.
- **For builders:** `LessonImage` takes `caption`. `LessonEditor` needs `maxCaption`, which the site takes from `limits.caption` (500). The server makes a caption one line and cuts off what is over the limit; one that isn't text is left out.
