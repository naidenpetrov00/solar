"use client";

import { useState } from "react";
import { projectLocales, projectTypes, hasProjectTranslation, type ProjectContent, type ProjectFieldErrors } from "@/lib/projects/model";
import type { SupportedLocale } from "../../../_lib/routes";
import { DashboardSelect } from "../../_components/dashboard-select";
import { LocalizedEditorSwitch } from "../../_components/localized-editor-switch";
import type { ProjectLabels } from "./labels";

type Props = {
  content: ProjectContent;
  labels: ProjectLabels["editorCopy"];
  errors: ProjectFieldErrors;
  interfaceLocale: SupportedLocale;
  onChange: (content: ProjectContent) => void;
};

export function ProjectContentFields({ content, labels, errors, interfaceLocale, onChange }: Props) {
  const [locale, setLocale] = useState<SupportedLocale>(interfaceLocale);
  const completed = {
    bg: hasProjectTranslation(content.translations.bg),
    en: hasProjectTranslation(content.translations.en),
    tr: hasProjectTranslation(content.translations.tr),
    uk: hasProjectTranslation(content.translations.uk),
  };

  function updateType(type: ProjectContent["type"]) {
    const changesFinancialGroup = (type === "investor_park") !== (content.type === "investor_park") || !type;
    if (changesFinancialGroup && (content.cost || content.billBefore || content.billAfter || content.revenue) &&
        !window.confirm(labels.changeTypeConfirm)) return;
    onChange({
      ...content,
      type,
      ...(changesFinancialGroup && {
        cost: "", billBefore: "", billAfter: "", comparableBills: false,
        revenue: "", revenueFrom: "", revenueTo: "",
      }),
    });
  }

  return (
    <section className="project-section" aria-labelledby="project-content-title">
      <h2 id="project-content-title">{labels.content}</h2>
      <div className="project-fields project-two-columns">
        <label className="project-field" htmlFor="project-type">
          {labels.type}
          <DashboardSelect
            id="project-type" name="type" value={content.type}
            aria-invalid={Boolean(errors.type)}
            aria-describedby={errors.type ? "project-type-error" : undefined}
            onChange={(event) => updateType(event.target.value as ProjectContent["type"])}
          >
            <option value="">{labels.selectType}</option>
            {projectTypes.map((type) => <option key={type} value={type}>{labels.types[type]}</option>)}
          </DashboardSelect>
          {errors.type && <span id="project-type-error" className="project-error">{labels.fields[errors.type]}</span>}
        </label>
        <label className="project-field" htmlFor="project-locality">
          {labels.locality}
          <input
            id="project-locality" name="locality" maxLength={160} value={content.locality}
            aria-invalid={Boolean(errors.locality)}
            aria-describedby={errors.locality ? "project-locality-error" : undefined}
            onChange={(event) => onChange({ ...content, locality: event.target.value })}
          />
          {errors.locality && <span id="project-locality-error" className="project-error">{labels.fields[errors.locality]}</span>}
        </label>
      </div>
      <label className="project-checkbox">
        <input type="checkbox" name="featured" checked={content.featured}
          onChange={(event) => onChange({ ...content, featured: event.target.checked })} />
        {labels.featured}
      </label>
      <p className="project-muted">{labels.translationHelp}</p>
      <LocalizedEditorSwitch
        activeLocale={locale} onChange={setLocale} idPrefix="project-text" variant="tabs"
        languageNames={labels.languages} statusByLocale={completed}
        completeLabel={labels.complete} incompleteLabel={labels.incomplete} ariaLabel={labels.languagePicker}
      />
      {projectLocales.map((language) => {
        const titleKey = `${language}.title` as const;
        const descriptionKey = `${language}.description` as const;
        const titleError = errors[titleKey];
        const descriptionError = errors[descriptionKey];
        const text = content.translations[language];
        const updateText = (key: "title" | "description", value: string) => onChange({
          ...content, translations: { ...content.translations, [language]: { ...text, [key]: value } },
        });
        return (
          <div className="project-fields" key={language} id={`project-text-panel-${language}`}
            role="tabpanel" aria-labelledby={`project-text-language-${language}`} hidden={language !== locale}>
            <label className="project-field" htmlFor={titleKey}>
              {labels.projectTitle}
              <input id={titleKey} name={titleKey} maxLength={200} value={text.title}
                aria-invalid={Boolean(titleError)} aria-describedby={titleError ? `${titleKey}-error` : undefined}
                onChange={(event) => updateText("title", event.target.value)} />
              {titleError && <span id={`${titleKey}-error`} className="project-error">{labels.fields[titleError]}</span>}
            </label>
            <label className="project-field" htmlFor={descriptionKey}>
              {labels.description}
              <textarea id={descriptionKey} name={descriptionKey} maxLength={800} rows={3} value={text.description}
                aria-invalid={Boolean(descriptionError)} aria-describedby={descriptionError
                  ? `${descriptionKey}-help ${descriptionKey}-error` : `${descriptionKey}-help`}
                onChange={(event) => updateText("description", event.target.value)} />
              <span id={`${descriptionKey}-help`} className="project-muted">{labels.descriptionHelp}</span>
              {descriptionError && <span id={`${descriptionKey}-error`} className="project-error">{labels.fields[descriptionError]}</span>}
            </label>
          </div>
        );
      })}
    </section>
  );
}

