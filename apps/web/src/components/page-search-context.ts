import { createContext } from "react";
import type { WorkspacePageOptions } from "../hooks/useWorkspaceInfinitePage";

export interface PageSearchScope {
  label: string;
  query: string;
  knowledgeFilters: WorkspacePageOptions;
  onSearchEverywhere?: (term: string) => void;
  onSearch: (query: string) => void;
  onSelect: (id: string, term: string) => void;
}

export const PageSearchContext = createContext<PageSearchScope | undefined>(undefined);
