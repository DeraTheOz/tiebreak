"use client";

import { useState, type ComponentProps } from "react";
import { Eye, EyeOff } from "lucide-react";
import { TextField } from "@/components/ui/text-field";
import { Button } from "@/components/ui/button";

export function PasswordField(props: ComponentProps<typeof TextField>) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="space-y-1">
      <TextField {...props} type={visible ? "text" : "password"} />
      <Button
        variant="quiet"
        disabled={props.disabled}
        aria-pressed={visible}
        aria-controls={props.id}
        onClick={() => setVisible(!visible)}
        className="text-sm mt-2">
        {visible ? (
          <EyeOff size={18} aria-hidden />
        ) : (
          <Eye size={18} aria-hidden />
        )}
        {visible ? "Hide" : "Show"} {props.label.toLowerCase()}
      </Button>
    </div>
  );
}
