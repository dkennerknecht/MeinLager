"use client";

import { useQuery } from "@tanstack/react-query";

import { fetchAttributeSets } from "@/features/technical-fields/api";

export const useAttributeSets = () => useQuery({ queryKey: ["attribute-sets"], queryFn: fetchAttributeSets });
