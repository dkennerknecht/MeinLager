"use client";

import { useQuery } from "@tanstack/react-query";

import { fetchCustomFields } from "@/features/custom-fields/api";

export const useCustomFields = () => useQuery({ queryKey: ["custom-fields"], queryFn: fetchCustomFields });
