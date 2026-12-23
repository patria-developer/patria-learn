import { createReactBlockSpec } from "@blocknote/react";
import { Video } from "../shared/Video";

export const youtube = createReactBlockSpec(
  { type: "youtube", propSchema: { videoId: { default: "" } }, content: "none" },
  { render: ({ block }) => <div className="video-block" contentEditable={false}><Video id={block.props.videoId} /></div> },
);
