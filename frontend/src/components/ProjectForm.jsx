import { useState } from "react";
import FieldError from "./FieldError";
import { Button } from "./Spinner";
import { collectErrors, description as checkDescription, fieldProps, maxLength, required } from "../utils/validation";

// Edits a project's name and description. onSubmit returns a promise; the button shows a spinner meanwhile.
export default function ProjectForm({ project, onSubmit, onCancel }) {
  const [name, setName] = useState(project.name);
  const [description, setDescription] = useState(project.description ?? "");
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;
    const found = collectErrors({ name: required(name, "Name") || maxLength(name, 150, "Name"), description: checkDescription(description) });
    setErrors(found);
    if (Object.keys(found).length) return;
    setSaving(true);
    await onSubmit({ name: name.trim(), description });
    setSaving(false);
  };

  return (
    <form className="form" onSubmit={handleSubmit} noValidate>
      <label>
        Name
        <input
          {...fieldProps("project-name", errors.name)}
          value={name}
          onChange={(e) => { setName(e.target.value); setErrors({}); }}
          autoFocus
        />
        <FieldError id="project-name" message={errors.name} />
      </label>
      <label>
        Description
        <textarea
          {...fieldProps("project-description", errors.description)}
          rows={4}
          value={description}
          onChange={(e) => { setDescription(e.target.value); setErrors({}); }}
        />
        <FieldError id="project-description" message={errors.description} />
      </label>
      <div className="form-actions">
        <button type="button" className="btn" disabled={saving} onClick={onCancel}>Cancel</button>
        <Button type="submit" className="btn btn-primary" loading={saving}>Save changes</Button>
      </div>
    </form>
  );
}
