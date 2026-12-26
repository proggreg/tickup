export default {
    vuetifyOptions: {
        labComponents: false,
        icons: {
            defaultSet: 'mdi' as const,
            sets: [
                {
                    name: 'mdi' as const,
                    component: 'VIcon',
                },
            ],
        },
        defaults: {
            VAppBar: {
                elevation: 0,
            },
            VSheet: {
                elevation: 10,
                width: 300,
                class: 'pa-4',
            },
            VBtn: {
                rounded: 'lg',
                elevation: 0,
                variant: 'plain',
                ripple: false,
            },
            VTextField: {
                rounded: 'lg',
                variant: 'outlined',
                density: 'compact',
                hideDetails: 'auto',
            },
            VCheckbox: {
                rounded: 'lg',
                hideDetails: 'auto',
            },
            VTextarea: {
                rounded: 'lg',
                variant: 'outlined',
            },
            VMenu: {
                // rounded: 'lg',
            },
            VCard: {
                rounded: 'lg',
                ripple: false,
            },
            VFab: {
                rounded: 'lg',
            },
            VSelect: {
                rounded: 'lg',
                hideDetails: true,
            },
        },
        theme: {
            themes: {
                // Redesign tokens (see "Redesign Tickup" #331). Dark is unchanged until its palette is decided.
                light: {
                    colors: {
                        primary: '#005ac2',
                        'primary-darken-1': '#004eaa',
                        'primary-container': '#dce8ff',
                        'on-primary-container': '#004eaa',
                        secondary: '#506076',
                        'secondary-darken-1': '#3f4d60',
                        background: '#f7f9fb',
                        'on-background': '#2a3439',
                        surface: '#ffffff',
                        'surface-light': '#f0f4f7',
                        'on-surface': '#2a3439',
                        error: '#ba1b24',
                        success: '#2f8a5e',
                        warning: '#e07b1f',
                    },
                    variables: {
                        'border-color': '#717c82',
                        'border-opacity': 0.16,
                    },
                },
                dark: {
                    colors: {
                        primary: '#FFFFFF',
                        secondary: '#000000',
                        surface: '#000000',
                        background: '#000000',
                        'surface-variant': '#1E1E1E',
                        'on-surface': '#FFFFFF',
                        'on-background': '#FFFFFF',
                    },
                },
            },
        },
    },
};
