import { Bot, FileText, Package, Users, Workflow } from 'lucide-react';
import type { ItemType } from '../shared/types';

export const TYPE_ICONS = { prompt: FileText, skill: Package, agent: Bot, workflow: Workflow, team: Users } satisfies Record<ItemType, unknown>;
