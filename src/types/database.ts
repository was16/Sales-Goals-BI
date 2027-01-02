
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "attempt_dismissals": {
                  Row: {
                    "dismissed_until": string,"member_id": string,"organization_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "dismissed_until": string,"member_id": string,"organization_id": string
                  }
                  Update: {
                    "dismissed_until"?: string,"member_id"?: string,"organization_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "attempt_dismissals_organization_id_member_id_fkey"
      columns: ["organization_id","member_id"]
isOneToOne: false
      referencedRelation: "memberships"
      referencedColumns: ["organization_id","id"]
    }
                  ]
                },"audit_log": {
                  Row: {
                    "action": string,"actor_id": string | null,"created_at": string,"entity": string,"entity_id": string,"id": string,"organization_id": string,"payload": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"created_at"?: string,"entity": string,"entity_id": string,"id"?: string,"organization_id": string,"payload": NonNullable<Json>
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"created_at"?: string,"entity"?: string,"entity_id"?: string,"id"?: string,"organization_id"?: string,"payload"?: NonNullable<Json>
                  }
                  Relationships: [
                    {
      foreignKeyName: "audit_log_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"calendar_dates": {
                  Row: {
                    "day": string,"effective_from": string,"effective_until": string | null,"id": string,"kind": Database["public"]['Enums']["calendar_date_kind"],"name": string,"organization_id": string,"repeats": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "day": string,"effective_from": string,"effective_until"?: string | null,"id"?: string,"kind": Database["public"]['Enums']["calendar_date_kind"],"name": string,"organization_id": string,"repeats": boolean
                  }
                  Update: {
                    "day"?: string,"effective_from"?: string,"effective_until"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["calendar_date_kind"],"name"?: string,"organization_id"?: string,"repeats"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "calendar_dates_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"goal_versions": {
                  Row: {
                    "effective_from": string,"id": string,"organization_id": string,"period": string,"seller_id": string | null,"target_amount": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "effective_from": string,"id"?: string,"organization_id": string,"period": string,"seller_id"?: string | null,"target_amount"?: number | null
                  }
                  Update: {
                    "effective_from"?: string,"id"?: string,"organization_id"?: string,"period"?: string,"seller_id"?: string | null,"target_amount"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "goal_versions_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "goal_versions_organization_id_seller_id_fkey"
      columns: ["organization_id","seller_id"]
isOneToOne: false
      referencedRelation: "memberships"
      referencedColumns: ["organization_id","id"]
    }
                  ]
                },"goals": {
                  Row: {
                    "created_at": string,"id": string,"organization_id": string,"period": string,"seller_id": string | null,"target_amount": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"organization_id": string,"period": string,"seller_id"?: string | null,"target_amount": number,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"organization_id"?: string,"period"?: string,"seller_id"?: string | null,"target_amount"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "goals_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "goals_organization_id_seller_id_fkey"
      columns: ["organization_id","seller_id"]
isOneToOne: false
      referencedRelation: "memberships"
      referencedColumns: ["organization_id","id"]
    }
                  ]
                },"invitations": {
                  Row: {
                    "accepted_at": string | null,"created_at": string,"email": string,"expires_at": string,"id": string,"invited_by": string,"organization_id": string,"role": Database["public"]['Enums']["member_role"],"token_hash": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"created_at"?: string,"email": string,"expires_at"?: string,"id"?: string,"invited_by"?: string,"organization_id": string,"role": Database["public"]['Enums']["member_role"],"token_hash": string
                  }
                  Update: {
                    "accepted_at"?: string | null,"created_at"?: string,"email"?: string,"expires_at"?: string,"id"?: string,"invited_by"?: string,"organization_id"?: string,"role"?: Database["public"]['Enums']["member_role"],"token_hash"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "invitations_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"memberships": {
                  Row: {
                    "created_at": string,"display_name": string,"id": string,"organization_id": string,"role": Database["public"]['Enums']["member_role"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"display_name": string,"id"?: string,"organization_id": string,"role": Database["public"]['Enums']["member_role"],"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"display_name"?: string,"id"?: string,"organization_id"?: string,"role"?: Database["public"]['Enums']["member_role"],"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "memberships_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"organizations": {
                  Row: {
                    "created_at": string,"currency": Database["public"]['Enums']["currency_code"],"email": string | null,"id": string,"legal_name": string | null,"name": string,"phone": string | null,"sale_count": number,"tax_id": string | null,"time_zone": string,"website": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"currency": Database["public"]['Enums']["currency_code"],"email"?: string | null,"id"?: string,"legal_name"?: string | null,"name": string,"phone"?: string | null,"sale_count"?: number,"tax_id"?: string | null,"time_zone": string,"website"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"currency"?: Database["public"]['Enums']["currency_code"],"email"?: string | null,"id"?: string,"legal_name"?: string | null,"name"?: string,"phone"?: string | null,"sale_count"?: number,"tax_id"?: string | null,"time_zone"?: string,"website"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"products": {
                  Row: {
                    "archived_at": string | null,"code": string,"created_at": string,"id": string,"name": string,"organization_id": string,"price": number
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"code": string,"created_at"?: string,"id"?: string,"name": string,"organization_id": string,"price": number
                  }
                  Update: {
                    "archived_at"?: string | null,"code"?: string,"created_at"?: string,"id"?: string,"name"?: string,"organization_id"?: string,"price"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "products_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"sale_items": {
                  Row: {
                    "code": string,"id": string,"list_price": number,"name": string,"organization_id": string,"position": number,"price": number,"product_id": string,"sale_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"id"?: string,"list_price": number,"name": string,"organization_id": string,"position": number,"price": number,"product_id": string,"sale_id": string
                  }
                  Update: {
                    "code"?: string,"id"?: string,"list_price"?: number,"name"?: string,"organization_id"?: string,"position"?: number,"price"?: number,"product_id"?: string,"sale_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sale_items_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sale_items_organization_id_product_id_fkey"
      columns: ["organization_id","product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "sale_items_organization_id_sale_id_fkey"
      columns: ["organization_id","sale_id"]
isOneToOne: false
      referencedRelation: "sales"
      referencedColumns: ["organization_id","id"]
    }
                  ]
                },"sale_return_items": {
                  Row: {
                    "organization_id": string,"return_id": string,"sale_item_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "organization_id": string,"return_id": string,"sale_item_id": string
                  }
                  Update: {
                    "organization_id"?: string,"return_id"?: string,"sale_item_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sale_return_items_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sale_return_items_organization_id_return_id_fkey"
      columns: ["organization_id","return_id"]
isOneToOne: false
      referencedRelation: "sale_returns"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "sale_return_items_organization_id_sale_item_id_fkey"
      columns: ["organization_id","sale_item_id"]
isOneToOne: false
      referencedRelation: "sale_items"
      referencedColumns: ["organization_id","id"]
    }
                  ]
                },"sale_returns": {
                  Row: {
                    "amount": number,"canceled_at": string | null,"fee": number,"id": string,"organization_id": string,"returned_at": string,"returned_on": string,"sale_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"canceled_at"?: string | null,"fee"?: number,"id"?: string,"organization_id": string,"returned_at"?: string,"returned_on": string,"sale_id": string
                  }
                  Update: {
                    "amount"?: number,"canceled_at"?: string | null,"fee"?: number,"id"?: string,"organization_id"?: string,"returned_at"?: string,"returned_on"?: string,"sale_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sale_returns_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sale_returns_organization_id_sale_id_fkey"
      columns: ["organization_id","sale_id"]
isOneToOne: false
      referencedRelation: "sales"
      referencedColumns: ["organization_id","id"]
    }
                  ]
                },"sales": {
                  Row: {
                    "amount": number,"canceled_at": string | null,"external_id": string | null,"id": string,"number": number,"occurred_at": string,"organization_id": string,"seller_id": string,"sold_on": string,"source": Database["public"]['Enums']["sale_source"]
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"canceled_at"?: string | null,"external_id"?: string | null,"id"?: string,"number": number,"occurred_at"?: string,"organization_id": string,"seller_id": string,"sold_on": string,"source"?: Database["public"]['Enums']["sale_source"]
                  }
                  Update: {
                    "amount"?: number,"canceled_at"?: string | null,"external_id"?: string | null,"id"?: string,"number"?: number,"occurred_at"?: string,"organization_id"?: string,"seller_id"?: string,"sold_on"?: string,"source"?: Database["public"]['Enums']["sale_source"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "sales_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sales_organization_id_seller_id_fkey"
      columns: ["organization_id","seller_id"]
isOneToOne: false
      referencedRelation: "memberships"
      referencedColumns: ["organization_id","id"]
    }
                  ]
                },"seller_codes": {
                  Row: {
                    "code": string,"organization_id": string,"seller_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"organization_id": string,"seller_id": string
                  }
                  Update: {
                    "code"?: string,"organization_id"?: string,"seller_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "seller_codes_organization_id_seller_id_fkey"
      columns: ["organization_id","seller_id"]
isOneToOne: true
      referencedRelation: "memberships"
      referencedColumns: ["organization_id","id"]
    }
                  ]
                },"seller_permissions": {
                  Row: {
                    "organization_id": string,"permission": Database["public"]['Enums']["seller_permission"],"seller_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "organization_id": string,"permission": Database["public"]['Enums']["seller_permission"],"seller_id": string
                  }
                  Update: {
                    "organization_id"?: string,"permission"?: Database["public"]['Enums']["seller_permission"],"seller_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "seller_permissions_organization_id_seller_id_fkey"
      columns: ["organization_id","seller_id"]
isOneToOne: false
      referencedRelation: "memberships"
      referencedColumns: ["organization_id","id"]
    }
                  ]
                },"tv_settings": {
                  Row: {
                    "attempts_channel": string,"channel": string,"last_refusal_at": string | null,"link_created_at": string | null,"organization_id": string,"owner_channel": string,"ranking_order": Database["public"]['Enums']["tv_order"],"show_amounts": boolean,"show_company": boolean,"show_ranking": boolean,"token_hash": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts_channel"?: string,"channel"?: string,"last_refusal_at"?: string | null,"link_created_at"?: string | null,"organization_id": string,"owner_channel"?: string,"ranking_order"?: Database["public"]['Enums']["tv_order"],"show_amounts"?: boolean,"show_company"?: boolean,"show_ranking"?: boolean,"token_hash"?: string | null
                  }
                  Update: {
                    "attempts_channel"?: string,"channel"?: string,"last_refusal_at"?: string | null,"link_created_at"?: string | null,"organization_id"?: string,"owner_channel"?: string,"ranking_order"?: Database["public"]['Enums']["tv_order"],"show_amounts"?: boolean,"show_company"?: boolean,"show_ranking"?: boolean,"token_hash"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "tv_settings_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: true
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"webhook_tokens": {
                  Row: {
                    "created_at": string,"id": string,"label": string,"organization_id": string,"revoked_at": string | null,"token_hash": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"label": string,"organization_id": string,"revoked_at"?: string | null,"token_hash": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"label"?: string,"organization_id"?: string,"revoked_at"?: string | null,"token_hash"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "webhook_tokens_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"work_weeks": {
                  Row: {
                    "effective_from": string,"organization_id": string,"weekdays": (number)[]
                  }
                  ComputedFields: never
                  Insert: {
                    "effective_from": string,"organization_id": string,"weekdays": (number)[]
                  }
                  Update: {
                    "effective_from"?: string,"organization_id"?: string,"weekdays"?: (number)[]
                  }
                  Relationships: [
                    {
      foreignKeyName: "work_weeks_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "accept_invitation":
{ Args: { "display_name": string,"token": string }; Returns: string
                           },
"add_calendar_date":
{ Args: { "day": string,"kind": Database["public"]['Enums']["calendar_date_kind"],"name": string,"organization_id": string,"repeats": boolean }; Returns: undefined
                           },
"attempts":
{ Args: Record<PropertyKey, never>; Returns: {
              "action": string,"author_kind": string,"author_name": string,"channel": string,"last_attempt": string,"last_day": string,"last_time": string,"organization_id": string,"organization_name": string,"payload": Json,"recorded": number
            }[]
                           },
"audit_entries":
{ Args: { "actions"?: (string)[],"before"?: string,"done_by"?: string,"from_day"?: string,"max_entries": number,"organization_id": string,"to_day"?: string }; Returns: {
              "action": string,"author_kind": string,"author_name": string,"day": string,"id": string,"payload": Json,"seller_name": string,"time": string,"token_label": string
            }[]
                           },
"cancel_return":
{ Args: { "organization_id": string,"return_id": string }; Returns: undefined
                           },
"cancel_sale":
{ Args: { "organization_id": string,"sale_id": string }; Returns: undefined
                           },
"create_invitation":
{ Args: { "email": string,"organization_id": string,"role": Database["public"]['Enums']["member_role"],"token_hash": string }; Returns: undefined
                           },
"create_organization":
{ Args: { "currency": Database["public"]['Enums']["currency_code"],"display_name": string,"name": string,"time_zone": string }; Returns: string
                           },
"create_product":
{ Args: { "code"?: string,"name": string,"organization_id": string,"price": number }; Returns: undefined
                           },
"create_tv_link":
{ Args: { "organization_id": string,"token_hash": string }; Returns: undefined
                           },
"create_webhook_token":
{ Args: { "label": string,"organization_id": string,"token_hash": string }; Returns: undefined
                           },
"current_day":
{ Args: { "organization_id": string }; Returns: string
                           },
"current_month":
{ Args: { "organization_id": string }; Returns: string
                           },
"dashboard":
{ Args: { "month"?: string,"organization_id": string }; Returns: Json
                           },
"dismiss_attempts":
{ Args: { "last_attempt": string,"organization_id": string }; Returns: undefined
                           },
"end_tv_link":
{ Args: { "organization_id": string }; Returns: undefined
                           },
"get_company_details":
{ Args: { "organization_id": string }; Returns: {
              "email": string,"legal_name": string,"name": string,"phone": string,"tax_id": string,"website": string
            }[]
                           },
"get_time_zone":
{ Args: { "organization_id": string }; Returns: string
                           },
"preview_invitation":
{ Args: { "token": string }; Returns: {
              "organization_name": string,"role": Database["public"]['Enums']["member_role"]
            }[]
                           },
"record_sale":
{ Args: { "items": Json,"organization_id": string,"seller_id"?: string }; Returns: number
                           },
"record_webhook_sale":
{ Args: { "currency"?: string,"external_id"?: string,"items"?: Json,"seller_code"?: string,"token": string }; Returns: {
              "created": boolean,"number": number,"sold_on": string
            }[]
                           },
"remove_calendar_date":
{ Args: { "date_id": string,"organization_id": string }; Returns: undefined
                           },
"return_sale":
{ Args: { "amount": number,"items"?: Json,"organization_id": string,"sale_id": string }; Returns: undefined
                           },
"revoke_invitation":
{ Args: { "invitation_id": string,"organization_id": string }; Returns: undefined
                           },
"revoke_webhook_token":
{ Args: { "organization_id": string,"token_id": string }; Returns: undefined
                           },
"sales_total":
{ Args: { "month": string,"organization_id": string }; Returns: number
                           },
"set_company_details":
{ Args: { "email": string,"legal_name": string,"name": string,"organization_id": string,"phone": string,"tax_id": string,"website": string }; Returns: undefined
                           },
"set_currency":
{ Args: { "currency": Database["public"]['Enums']["currency_code"],"organization_id": string }; Returns: undefined
                           },
"set_goals":
{ Args: { "changes": Json,"organization_id": string,"period": string }; Returns: undefined
                           },
"set_my_name":
{ Args: { "display_name": string }; Returns: undefined
                           },
"set_product_archived":
{ Args: { "archived": boolean,"organization_id": string,"product_id": string }; Returns: undefined
                           },
"set_seller_permissions":
{ Args: { "organization_id": string,"permissions": (Database["public"]['Enums']["seller_permission"])[],"seller_id": string }; Returns: undefined
                           },
"set_time_zone":
{ Args: { "organization_id": string,"time_zone": string }; Returns: undefined
                           },
"set_tv_settings":
{ Args: { "organization_id": string,"ranking_order": Database["public"]['Enums']["tv_order"],"show_amounts": boolean,"show_company": boolean,"show_ranking": boolean }; Returns: undefined
                           },
"set_work_week":
{ Args: { "organization_id": string,"weekdays": (number)[] }; Returns: undefined
                           },
"tv":
{ Args: { "amounts": boolean,"organization_id": string,"ranking_order": Database["public"]['Enums']["tv_order"] }; Returns: Json
                           },
"tv_by_link":
{ Args: { "amounts"?: boolean,"token": string }; Returns: Json
                           },
"update_product":
{ Args: { "code": string,"name": string,"organization_id": string,"price": number,"product_id": string }; Returns: undefined
                           }
          }
          Enums: {
            "calendar_date_kind": "day_off"|"work_day","currency_code": "USD"|"BRL"|"EUR","member_role": "seller"|"manager"|"owner","sale_source": "manual"|"webhook","seller_permission": "record_sales"|"cancel_sales"|"return_sales"|"view_goals"|"view_members"|"view_own_progress"|"view_company_progress"|"view_ranking"|"view_charts"|"view_top_products","tv_order": "goal"|"net"|"sales"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "calendar_date_kind": ["day_off", "work_day"],"currency_code": ["USD", "BRL", "EUR"],"member_role": ["seller", "manager", "owner"],"sale_source": ["manual", "webhook"],"seller_permission": ["record_sales", "cancel_sales", "return_sales", "view_goals", "view_members", "view_own_progress", "view_company_progress", "view_ranking", "view_charts", "view_top_products"],"tv_order": ["goal", "net", "sales"]
          }
        }
} as const
