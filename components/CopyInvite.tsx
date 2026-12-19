"use client";

import { useState } from "react";

export default function CopyInvite({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="row">
      <code className="invite">{url}</code>
      <button className="ghost" onClick={() => navigator.clipboard.writeText(url).then(() => setCopied(true))}>
        {copied ? "Copied" : "Copy link"}
      </button>
    </div>
  );
}
