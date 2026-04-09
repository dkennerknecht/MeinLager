export type AttributeSet = {
  id: string;
  name: string;
  description?: string | null;
  attributes: Array<{
    id: string;
    key: string;
    label: string;
    data_type: string;
    required: boolean;
    position: number;
    unit?: string | null;
    help_text?: string | null;
  }>;
};
