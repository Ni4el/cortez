export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      authors: {
        Row: {
          id: string;
          slug: string;
          name: string;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["authors"]["Row"]> & { slug: string; name: string };
        Update: Partial<Database["public"]["Tables"]["authors"]["Row"]>;
        Relationships: [];
      };
      artworks: {
        Row: {
          id: string;
          slug: string;
          image_id: string | null;
          availability: "available" | "reserved" | "sold" | "gifted" | "not_for_sale";
          title: string | null;
          description: string | null;
          year: string | null;
          method: "Olej na płycie" | "Olej na płótnie" | "Ołówek na papierze" | null;
          size: string | null;
          place: "galeria36 Kraków" | "katowicka" | "krasinskiego";
          author: string | null;
          publication_status: "draft" | "published" | "hidden";
          frame: boolean | null;
          colors: string | null;
          sale_mode: "direct" | "inquiry" | "none";
          is_main: boolean;
          order: number;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["artworks"]["Row"]> & { slug: string };
        Update: Partial<Database["public"]["Tables"]["artworks"]["Row"]>;
        Relationships: [];
      };
      currencies: {
        Row: { code: string; name: string; format_locale: string; symbol_position: string; max_fraction_digits: number; pln_rate: number | null };
        Insert: { code: string; name: string; format_locale?: string; symbol_position?: string; max_fraction_digits?: number; pln_rate?: number | null };
        Update: Partial<Database["public"]["Tables"]["currencies"]["Row"]>;
        Relationships: [];
      };
      language_currencies: {
        Row: { language_code: string; currency_code: string };
        Insert: { language_code: string; currency_code: string };
        Update: Partial<Database["public"]["Tables"]["language_currencies"]["Row"]>;
        Relationships: [];
      };
      artwork_prices: {
        Row: { artwork_id: string; currency_code: string; amount: number };
        Insert: { artwork_id: string; currency_code: string; amount: number };
        Update: Partial<Database["public"]["Tables"]["artwork_prices"]["Row"]>;
        Relationships: [];
      };
      artwork_reservations: {
        Row: { id: string; artwork_id: string; buyer_email: string; status: "active" | "expired" | "cancelled" | "completed"; reserved_at: string; expires_at: string; created_at: string; locale: string; price_amount: number | null; currency_code: string | null; buyer_confirmation_sent_at: string | null; gallery_notification_sent_at: string | null; reminder_sent_at: string | null };
        Insert: { id?: string; artwork_id: string; buyer_email: string; status?: "active" | "expired" | "cancelled" | "completed"; reserved_at?: string; expires_at: string; created_at?: string; locale?: string; price_amount?: number | null; currency_code?: string | null; buyer_confirmation_sent_at?: string | null; gallery_notification_sent_at?: string | null; reminder_sent_at?: string | null };
        Update: Partial<Database["public"]["Tables"]["artwork_reservations"]["Insert"]>;
        Relationships: [];
      };
      artwork_publish_settings: {
        Row: { id: boolean; interval_days: number; max_batch: number; next_run_at: string | null; updated_at: string };
        Insert: { id?: boolean; interval_days?: number; max_batch?: number; next_run_at?: string | null; updated_at?: string };
        Update: Partial<Database["public"]["Tables"]["artwork_publish_settings"]["Insert"]>;
        Relationships: [];
      };
      artwork_publish_queue: {
        Row: { artwork_id: string; position: number; created_at: string };
        Insert: { artwork_id: string; position?: number; created_at?: string };
        Update: Partial<Database["public"]["Tables"]["artwork_publish_queue"]["Insert"]>;
        Relationships: [];
      };
      landing_featured_artworks: {
        Row: { artwork_id: string; sort_order: number; created_at: string };
        Insert: { artwork_id: string; sort_order?: number; created_at?: string };
        Update: Partial<Database["public"]["Tables"]["landing_featured_artworks"]["Insert"]>;
        Relationships: [];
      };
      framed_gallery_artworks: {
        Row: { artwork_id: string; sort_order: number; created_at: string };
        Insert: { artwork_id: string; sort_order?: number; created_at?: string };
        Update: Partial<Database["public"]["Tables"]["framed_gallery_artworks"]["Insert"]>;
        Relationships: [];
      };
      artwork_external_sources: {
        Row: { id: string; artwork_id: string; source: string; external_product_id: string | null; external_url: string | null; last_seen_at: string | null; last_synced_at: string | null; sync_enabled: boolean; created_at: string; updated_at: string };
        Insert: { id?: string; artwork_id: string; source: string; external_product_id?: string | null; external_url?: string | null; sync_enabled?: boolean };
        Update: Partial<Database["public"]["Tables"]["artwork_external_sources"]["Insert"]>;
        Relationships: [];
      };
      artwork_external_source_state: {
        Row: { id: string; external_source_id: string; external_status: string | null; external_price: number | null; external_currency: string | null; external_quantity: number | null; last_observed_at: string | null; updated_at: string; raw_data: unknown };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      ahg36_sync_runs: {
        Row: { id: string; started_at: string; finished_at: string | null; status: string; found_count: number; updated_count: number; sold_count: number; missing_count: number; price_changes: number; quantity_changes: number; error_message: string | null; report_data: unknown };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      ahg36_ignored_products: {
        Row: { id: string; source: string; external_product_id: string; external_url: string | null; product_title: string | null; reason: string; created_at: string };
        Insert: { id?: string; source?: string; external_product_id: string; external_url?: string | null; product_title?: string | null; reason: string; created_at?: string };
        Update: Partial<Database["public"]["Tables"]["ahg36_ignored_products"]["Insert"]>;
        Relationships: [];
      };
      ahg36_sync_settings: {
        Row: { id: boolean; automation_enabled: boolean; run_at: string; timezone: string; interval_days: number; last_sync_at: string | null; updated_at: string };
        Insert: { id?: boolean; automation_enabled?: boolean; run_at?: string; timezone?: string; interval_days?: number; last_sync_at?: string | null; updated_at?: string };
        Update: Partial<Database["public"]["Tables"]["ahg36_sync_settings"]["Insert"]>;
        Relationships: [];
      };
      artwork_availability_history: {
        Row: { id: string; artwork_id: string; sync_run_id: string; change_type: string; old_value: unknown; new_value: unknown; created_at: string };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      artwork_translations: {
        Row: { artwork_id: string; language_code: string; title: string | null; description: string | null };
        Insert: { artwork_id: string; language_code: string; title?: string | null; description?: string | null };
        Update: Partial<Database["public"]["Tables"]["artwork_translations"]["Row"]>;
        Relationships: [];
      };
      exhibition_translations: {
        Row: { exhibition_id: string; language_code: string; title: string | null; description: string | null };
        Insert: { exhibition_id: string; language_code: string; title?: string | null; description?: string | null };
        Update: Partial<Database["public"]["Tables"]["exhibition_translations"]["Row"]>;
        Relationships: [];
      };
      rooms: {
        Row: { id: string; slug: string; label: string | null; parent_room_id: string | null; is_primary: boolean; kind: "room" | "view"; artwork_id: string | null; is_published: boolean; sort_order: number; created_at: string; updated_at: string };
        Insert: Partial<Database["public"]["Tables"]["rooms"]["Row"]> & { slug: string };
        Update: Partial<Database["public"]["Tables"]["rooms"]["Row"]>;
        Relationships: [];
      };
      media_assets: {
        Row: { id: string; storage_bucket: string; storage_path: string; role: "thumbnail" | "wall_view" | "high_resolution" | "room_image"; mime_type: string; width: number | null; height: number | null; byte_size: number | null; alt_text: string | null; is_public: boolean; artwork_id: string | null; room_id: string | null; exhibition_id: string | null; sort_order: number; created_at: string };
        Insert: Partial<Database["public"]["Tables"]["media_assets"]["Row"]> & { storage_bucket: string; storage_path: string; role: Database["public"]["Tables"]["media_assets"]["Row"]["role"]; mime_type: string };
        Update: Partial<Database["public"]["Tables"]["media_assets"]["Row"]>;
        Relationships: [];
      };
      room_hotspots: {
        Row: { id: string; room_id: string; kind: "artwork" | "room"; points: Json; accessible_label: string; artwork_id: string | null; target_room_id: string | null; created_at: string };
        Insert: Partial<Database["public"]["Tables"]["room_hotspots"]["Row"]> & { room_id: string; kind: "artwork" | "room"; points: Json; accessible_label: string };
        Update: Partial<Database["public"]["Tables"]["room_hotspots"]["Row"]>;
        Relationships: [];
      };
      exhibitions: {
        Row: { id: string; slug: string; title: string; venue: string | null; start_date: string | null; end_date: string | null; description: string | null; is_published: boolean; sort_order: number; created_at: string; updated_at: string };
        Insert: Partial<Database["public"]["Tables"]["exhibitions"]["Row"]> & { slug: string; title: string };
        Update: Partial<Database["public"]["Tables"]["exhibitions"]["Row"]>;
        Relationships: [];
      };
      tags: {
        Row: { id: string; name: string; created_at: string };
        Insert: Partial<Database["public"]["Tables"]["tags"]["Row"]> & { name: string };
        Update: Partial<Database["public"]["Tables"]["tags"]["Row"]>;
        Relationships: [];
      };
      artwork_tags: {
        Row: { artwork_id: string; tag_id: string; is_visible: boolean; created_at: string };
        Insert: { artwork_id: string; tag_id: string; is_visible?: boolean; created_at?: string };
        Update: Partial<Database["public"]["Tables"]["artwork_tags"]["Row"]>;
        Relationships: [];
      };
      catalog_tags: {
        Row: { tag_id: string; label: string | null; label_translations: Json; sort_order: number; created_at: string };
        Insert: { tag_id: string; label?: string | null; label_translations?: Json; sort_order?: number; created_at?: string };
        Update: Partial<Database["public"]["Tables"]["catalog_tags"]["Row"]>;
        Relationships: [];
      };
      catalogs: {
        Row: { id: string; tag_id: string | null; label: string | null; label_translations: Json; sort_order: number; created_at: string };
        Insert: { id?: string; tag_id?: string | null; label?: string | null; label_translations?: Json; sort_order?: number; created_at?: string };
        Update: Partial<Database["public"]["Tables"]["catalogs"]["Row"]>;
        Relationships: [];
      };
      catalog_artworks: {
        Row: { catalog_id: string; artwork_id: string; is_visible: boolean; created_at: string };
        Insert: { catalog_id: string; artwork_id: string; is_visible?: boolean; created_at?: string };
        Update: Partial<Database["public"]["Tables"]["catalog_artworks"]["Row"]>;
        Relationships: [];
      };
      admin_users: {
        Row: { user_id: string; created_at: string };
        Insert: { user_id: string; created_at?: string };
        Update: Partial<Database["public"]["Tables"]["admin_users"]["Row"]>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      reserve_artwork: {
        Args: { p_slug: string; p_email: string; p_locale?: string; p_currency?: string };
        Returns: { reservation_id: string; artwork_id: string; title: string | null; size: string | null; buyer_email: string; expires_at: string; locale?: string; price_amount?: number | null; currency_code?: string | null };
      };
    };
    Enums: {
      enum_availability: "available" | "reserved" | "sold" | "gifted" | "not_for_sale";
      enum_method: "Olej na płycie" | "Olej na płótnie" | "Ołówek na papierze";
      enum_status: "draft" | "published" | "hidden";
      enum_place: "galeria36 Kraków" | "katowicka" | "krasinskiego";
      sale_mode: "direct" | "inquiry" | "none";
      media_role: "thumbnail" | "wall_view" | "high_resolution" | "room_image";
      hotspot_type: "artwork" | "room";
    };
    CompositeTypes: Record<string, never>;
  };
};
