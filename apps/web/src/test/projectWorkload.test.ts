import { expect, it } from "vitest";
import { projectProjections } from "../domain/projectModule";
import { projectWorkload } from "./projectWorkload";

it.each([0, 10, 100])("builds a reproducible workload of %i projects", size => {
  const state = projectWorkload(size);
  expect(state).toEqual(projectWorkload(size));
  expect(state.knowledge.filter(item => item.resourceFormat === "book")).toHaveLength(size * 6);
  const projects = projectProjections(state);
  expect(projects).toHaveLength(size);
  for (const project of projects) {
    expect(project.actions).toHaveLength(10);
    expect(project.knowledge).toHaveLength(10);
    expect(project.recurringActionTemplates).toHaveLength(1);
  }
});
